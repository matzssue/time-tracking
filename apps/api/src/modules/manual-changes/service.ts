import {
  cutToMinute,
  minutesBetween,
  Temporal,
  type Break,
  type BreakChangeRequest,
  type EntryCategory,
  type IsoWeek,
  type TimeEntry,
  type TimeEntryChangeRequest,
  type TimeSpan,
  type User,
  type WorkDay,
  type WorkDayChangeRequest,
} from "@time-tracking/shared";
import { and, eq } from "drizzle-orm";
import { writeAuditRecord, type AuditRecord } from "../../audit/write-audit-record";
import { canChangeTimeData, canRecordTime } from "../../authorization/policies";
import type { Clock } from "../../clock";
import type { Database, Transaction } from "../../db/client";
import { toDatabaseInstant } from "../../db/instants";
import { lockOwner } from "../../db/lock-owner";
import { breaks, projectMembers, timeEntries, workDays } from "../../db/schema";
import { DomainError } from "../../errors";
import {
  breakView,
  timeEntryView,
  workDayView,
  type BreakRow,
  type TimeEntryRow,
  type WorkDayRow,
} from "../../time-data/views";
import { ensureWeekIsOpen, isSameWeek, weekOfInstant, weekOfWorkDay } from "../../time-data/week";
import { findWorkDayContaining, hasBreakOrEntry, hasBreakOrEntryOutside } from "./queries";

type ManualChange = { tx: Transaction; actor: User; now: Temporal.Instant; reason: string };

type ManualChangeAudit = Pick<
  AuditRecord,
  "action" | "entityId" | "week" | "oldValue" | "newValue"
>;

type EntryTarget = { projectId: string | null; category: EntryCategory | null };

function auditManualChange(change: ManualChange, record: ManualChangeAudit): Promise<void> {
  return writeAuditRecord(change.tx, {
    ...record,
    occurredAt: change.now,
    actorId: change.actor.id,
    subjectUserId: change.actor.id,
    reason: change.reason,
  });
}

// The role is checked before anything is loaded, so a 403 never reveals that a record exists (O-5).
async function changeOwnTimeData<Result>(
  db: Database,
  clock: Clock,
  actor: User,
  reason: string,
  applyChange: (change: ManualChange) => Promise<Result>,
): Promise<Result> {
  if (canRecordTime(actor) === "forbidden") {
    throw new DomainError("FORBIDDEN");
  }
  return db.transaction(async (tx) => {
    await lockOwner(tx, actor.id);
    const now = cutToMinute(clock.now());
    return applyChange({ tx, actor, now, reason });
  });
}

function onlyRow<Row>(rows: Row[]): Row {
  const [row] = rows;
  if (row === undefined) {
    throw new Error("The statement returned no row.");
  }
  return row;
}

function timeRangeOf(startedAt: string, endedAt: string, now: Temporal.Instant): TimeSpan {
  const start = cutToMinute(Temporal.Instant.from(startedAt));
  const end = cutToMinute(Temporal.Instant.from(endedAt));
  if (minutesBetween(start, end) <= 0) {
    throw new DomainError("INVALID_TIME_RANGE");
  }
  if (Temporal.Instant.compare(end, now) > 0) {
    throw new DomainError("TIME_IN_FUTURE");
  }
  return { start, end };
}

function ensureOwnRecord<Row extends { userId: string }>(
  change: ManualChange,
  row: Row | undefined,
): Row {
  if (row === undefined || canChangeTimeData(change.actor, row.userId) !== "allow") {
    throw new DomainError("NOT_FOUND");
  }
  return row;
}

function ensureNotRunning(endedAt: Date | null): void {
  if (endedAt === null) {
    throw new DomainError("RECORD_RUNNING");
  }
}

async function ensureOpenWeekOf(change: ManualChange, workDay: WorkDayRow): Promise<IsoWeek> {
  const week = weekOfWorkDay(workDay);
  await ensureWeekIsOpen(change.tx, change.actor.id, week);
  return week;
}

function ensureSameWeek(week: IsoWeek, clockedInAt: Temporal.Instant): void {
  if (!isSameWeek(week, weekOfInstant(clockedInAt))) {
    throw new DomainError("WEEK_CHANGE_NOT_ALLOWED");
  }
}

async function loadOwnWorkDay(change: ManualChange, id: string): Promise<WorkDayRow> {
  const workDay = await change.tx.query.workDays.findFirst({ where: eq(workDays.id, id) });
  return ensureOwnRecord(change, workDay);
}

async function loadOwnBreak(change: ManualChange, id: string): Promise<BreakRow> {
  const breakRow = await change.tx.query.breaks.findFirst({ where: eq(breaks.id, id) });
  return ensureOwnRecord(change, breakRow);
}

async function loadOwnTimeEntry(change: ManualChange, id: string): Promise<TimeEntryRow> {
  const entry = await change.tx.query.timeEntries.findFirst({ where: eq(timeEntries.id, id) });
  return ensureOwnRecord(change, entry);
}

async function loadWorkDayOf(
  change: ManualChange,
  record: { workDayId: string },
): Promise<WorkDayRow> {
  const workDay = await change.tx.query.workDays.findFirst({
    where: eq(workDays.id, record.workDayId),
  });
  if (workDay === undefined) {
    throw new Error("The work day of a break or entry is missing.");
  }
  return workDay;
}

async function requireWorkDayContaining(
  change: ManualChange,
  range: TimeSpan,
): Promise<WorkDayRow> {
  const workDay = await findWorkDayContaining(change.tx, change.actor.id, range);
  if (workDay === undefined) {
    throw new DomainError("OUTSIDE_WORK_DAY");
  }
  return workDay;
}

async function ensureStaysInWorkDay(
  change: ManualChange,
  range: TimeSpan,
  workDayId: string,
): Promise<void> {
  const workDay = await requireWorkDayContaining(change, range);
  if (workDay.id !== workDayId) {
    throw new DomainError("OUTSIDE_WORK_DAY");
  }
}

async function ensureProjectMember(change: ManualChange, projectId: string): Promise<void> {
  const membership = await change.tx.query.projectMembers.findFirst({
    where: and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, change.actor.id)),
  });
  if (membership === undefined) {
    throw new DomainError("NOT_FOUND");
  }
}

// Membership is checked only for a project the entry did not have before, so changing the times
// of an entry keeps its project even after the user has left it (O-29).
async function entryTargetOf(
  change: ManualChange,
  request: TimeEntryChangeRequest,
  currentProjectId: string | null,
): Promise<EntryTarget> {
  if ("projectId" in request) {
    if (request.projectId !== currentProjectId) {
      await ensureProjectMember(change, request.projectId);
    }
    return { projectId: request.projectId, category: null };
  }
  return { projectId: null, category: request.category };
}

export async function createWorkDay(
  db: Database,
  clock: Clock,
  actor: User,
  request: WorkDayChangeRequest,
): Promise<WorkDay> {
  return changeOwnTimeData(db, clock, actor, request.reason, async (change) => {
    const range = timeRangeOf(request.clockedInAt, request.clockedOutAt, change.now);
    const week = weekOfInstant(range.start);
    await ensureWeekIsOpen(change.tx, actor.id, week);
    const workDay = onlyRow(
      await change.tx
        .insert(workDays)
        .values({
          userId: actor.id,
          clockedInAt: toDatabaseInstant(range.start),
          clockedOutAt: toDatabaseInstant(range.end),
        })
        .returning(),
    );
    await auditManualChange(change, {
      action: "work_day.created",
      entityId: workDay.id,
      week,
      newValue: workDayView(workDay),
    });
    return workDayView(workDay);
  });
}

export async function updateWorkDay(
  db: Database,
  clock: Clock,
  actor: User,
  id: string,
  request: WorkDayChangeRequest,
): Promise<WorkDay> {
  return changeOwnTimeData(db, clock, actor, request.reason, async (change) => {
    const range = timeRangeOf(request.clockedInAt, request.clockedOutAt, change.now);
    const before = await loadOwnWorkDay(change, id);
    const week = await ensureOpenWeekOf(change, before);
    ensureNotRunning(before.clockedOutAt);
    ensureSameWeek(week, range.start);
    if (await hasBreakOrEntryOutside(change.tx, before.id, range)) {
      throw new DomainError("OUTSIDE_WORK_DAY");
    }
    const after = onlyRow(
      await change.tx
        .update(workDays)
        .set({
          clockedInAt: toDatabaseInstant(range.start),
          clockedOutAt: toDatabaseInstant(range.end),
        })
        .where(eq(workDays.id, before.id))
        .returning(),
    );
    await auditManualChange(change, {
      action: "work_day.updated",
      entityId: before.id,
      week,
      oldValue: workDayView(before),
      newValue: workDayView(after),
    });
    return workDayView(after);
  });
}

export async function deleteWorkDay(
  db: Database,
  clock: Clock,
  actor: User,
  id: string,
  reason: string,
): Promise<void> {
  return changeOwnTimeData(db, clock, actor, reason, async (change) => {
    const before = await loadOwnWorkDay(change, id);
    const week = await ensureOpenWeekOf(change, before);
    ensureNotRunning(before.clockedOutAt);
    if (await hasBreakOrEntry(change.tx, before.id)) {
      throw new DomainError("WORK_DAY_NOT_EMPTY");
    }
    await change.tx.delete(workDays).where(eq(workDays.id, before.id));
    await auditManualChange(change, {
      action: "work_day.deleted",
      entityId: before.id,
      week,
      oldValue: workDayView(before),
    });
  });
}

export async function createBreak(
  db: Database,
  clock: Clock,
  actor: User,
  request: BreakChangeRequest,
): Promise<Break> {
  return changeOwnTimeData(db, clock, actor, request.reason, async (change) => {
    const range = timeRangeOf(request.startedAt, request.endedAt, change.now);
    const workDay = await requireWorkDayContaining(change, range);
    const week = await ensureOpenWeekOf(change, workDay);
    const breakRow = onlyRow(
      await change.tx
        .insert(breaks)
        .values({
          userId: actor.id,
          workDayId: workDay.id,
          startedAt: toDatabaseInstant(range.start),
          endedAt: toDatabaseInstant(range.end),
        })
        .returning(),
    );
    await auditManualChange(change, {
      action: "break.created",
      entityId: breakRow.id,
      week,
      newValue: breakView(breakRow),
    });
    return breakView(breakRow);
  });
}

export async function updateBreak(
  db: Database,
  clock: Clock,
  actor: User,
  id: string,
  request: BreakChangeRequest,
): Promise<Break> {
  return changeOwnTimeData(db, clock, actor, request.reason, async (change) => {
    const range = timeRangeOf(request.startedAt, request.endedAt, change.now);
    const before = await loadOwnBreak(change, id);
    const week = await ensureOpenWeekOf(change, await loadWorkDayOf(change, before));
    ensureNotRunning(before.endedAt);
    await ensureStaysInWorkDay(change, range, before.workDayId);
    const after = onlyRow(
      await change.tx
        .update(breaks)
        .set({ startedAt: toDatabaseInstant(range.start), endedAt: toDatabaseInstant(range.end) })
        .where(eq(breaks.id, before.id))
        .returning(),
    );
    await auditManualChange(change, {
      action: "break.updated",
      entityId: before.id,
      week,
      oldValue: breakView(before),
      newValue: breakView(after),
    });
    return breakView(after);
  });
}

export async function deleteBreak(
  db: Database,
  clock: Clock,
  actor: User,
  id: string,
  reason: string,
): Promise<void> {
  return changeOwnTimeData(db, clock, actor, reason, async (change) => {
    const before = await loadOwnBreak(change, id);
    const week = await ensureOpenWeekOf(change, await loadWorkDayOf(change, before));
    ensureNotRunning(before.endedAt);
    await change.tx.delete(breaks).where(eq(breaks.id, before.id));
    await auditManualChange(change, {
      action: "break.deleted",
      entityId: before.id,
      week,
      oldValue: breakView(before),
    });
  });
}

export async function createTimeEntry(
  db: Database,
  clock: Clock,
  actor: User,
  request: TimeEntryChangeRequest,
): Promise<TimeEntry> {
  return changeOwnTimeData(db, clock, actor, request.reason, async (change) => {
    const range = timeRangeOf(request.startedAt, request.endedAt, change.now);
    const workDay = await requireWorkDayContaining(change, range);
    const week = await ensureOpenWeekOf(change, workDay);
    const target = await entryTargetOf(change, request, null);
    const entry = onlyRow(
      await change.tx
        .insert(timeEntries)
        .values({
          userId: actor.id,
          workDayId: workDay.id,
          ...target,
          startedAt: toDatabaseInstant(range.start),
          endedAt: toDatabaseInstant(range.end),
        })
        .returning(),
    );
    await auditManualChange(change, {
      action: "time_entry.created",
      entityId: entry.id,
      week,
      newValue: timeEntryView(entry),
    });
    return timeEntryView(entry);
  });
}

export async function updateTimeEntry(
  db: Database,
  clock: Clock,
  actor: User,
  id: string,
  request: TimeEntryChangeRequest,
): Promise<TimeEntry> {
  return changeOwnTimeData(db, clock, actor, request.reason, async (change) => {
    const range = timeRangeOf(request.startedAt, request.endedAt, change.now);
    const before = await loadOwnTimeEntry(change, id);
    const week = await ensureOpenWeekOf(change, await loadWorkDayOf(change, before));
    ensureNotRunning(before.endedAt);
    await ensureStaysInWorkDay(change, range, before.workDayId);
    const target = await entryTargetOf(change, request, before.projectId);
    const after = onlyRow(
      await change.tx
        .update(timeEntries)
        .set({
          ...target,
          startedAt: toDatabaseInstant(range.start),
          endedAt: toDatabaseInstant(range.end),
        })
        .where(eq(timeEntries.id, before.id))
        .returning(),
    );
    await auditManualChange(change, {
      action: "time_entry.updated",
      entityId: before.id,
      week,
      oldValue: timeEntryView(before),
      newValue: timeEntryView(after),
    });
    return timeEntryView(after);
  });
}

export async function deleteTimeEntry(
  db: Database,
  clock: Clock,
  actor: User,
  id: string,
  reason: string,
): Promise<void> {
  return changeOwnTimeData(db, clock, actor, reason, async (change) => {
    const before = await loadOwnTimeEntry(change, id);
    const week = await ensureOpenWeekOf(change, await loadWorkDayOf(change, before));
    ensureNotRunning(before.endedAt);
    await change.tx.delete(timeEntries).where(eq(timeEntries.id, before.id));
    await auditManualChange(change, {
      action: "time_entry.deleted",
      entityId: before.id,
      week,
      oldValue: timeEntryView(before),
    });
  });
}
