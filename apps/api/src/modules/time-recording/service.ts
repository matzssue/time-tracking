import {
  cutToMinute,
  isoWeekOf,
  localDateOf,
  minutesBetween,
  type AuditAction,
  type EntryCategory,
  type IsoWeek,
  type StartTimerRequest,
  type Temporal,
  type Today,
  type User,
} from "@time-tracking/shared";
import { and, eq } from "drizzle-orm";
import { canRecordTime } from "../../authorization/policies";
import type { Clock } from "../../clock";
import type { Database, Transaction } from "../../db/client";
import { fromDatabaseInstant, toDatabaseInstant } from "../../db/instants";
import { lockOwner } from "../../db/lock-owner";
import {
  auditLog,
  breaks,
  projectMembers,
  timeEntries,
  timesheets,
  workDays,
} from "../../db/schema";
import { DomainError, type ErrorCode } from "../../errors";
import {
  breakView,
  findOpenWorkDay,
  findRunningBreak,
  findRunningEntry,
  loadToday,
  timeEntryView,
  workDayView,
  type BreakRow,
  type TimeEntryRow,
  type WorkDayRow,
} from "./queries";

type Change = { tx: Transaction; actor: User; now: Temporal.Instant };

type AuditRecord = {
  action: AuditAction;
  entityId: string;
  week: IsoWeek;
  oldValue?: unknown;
  newValue?: unknown;
};

function ensureCanRecordTime(actor: User): void {
  if (canRecordTime(actor) === "forbidden") {
    throw new DomainError("FORBIDDEN");
  }
}

// "now" is read after the lock, so the changes of one user, queued by the lock, get times in order.
async function recordTime(
  db: Database,
  clock: Clock,
  actor: User,
  applyChange: (change: Change) => Promise<void>,
): Promise<Today> {
  ensureCanRecordTime(actor);
  return db.transaction(async (tx) => {
    await lockOwner(tx, actor.id);
    const now = cutToMinute(clock.now());
    await applyChange({ tx, actor, now });
    return loadToday(tx, actor.id, now);
  });
}

async function writeAuditRecord(change: Change, record: AuditRecord): Promise<void> {
  await change.tx.insert(auditLog).values({
    occurredAt: toDatabaseInstant(change.now),
    actorId: change.actor.id,
    subjectUserId: change.actor.id,
    action: record.action,
    entityId: record.entityId,
    isoYear: record.week.isoYear,
    isoWeek: record.week.isoWeek,
    oldValue: record.oldValue ?? null,
    newValue: record.newValue ?? null,
  });
}

function onlyRow<Row>(rows: Row[]): Row {
  const [row] = rows;
  if (row === undefined) {
    throw new Error("The statement returned no row.");
  }
  return row;
}

function weekOfWorkDay(workDay: WorkDayRow): IsoWeek {
  return isoWeekOf(localDateOf(fromDatabaseInstant(workDay.clockedInAt)));
}

function wouldHaveZeroLength(startedAt: Date, now: Temporal.Instant): boolean {
  return minutesBetween(fromDatabaseInstant(startedAt), now) === 0;
}

async function requireOpenWorkDay(change: Change, errorCode: ErrorCode): Promise<WorkDayRow> {
  const workDay = await findOpenWorkDay(change.tx, change.actor.id);
  if (workDay === undefined) {
    throw new DomainError(errorCode);
  }
  return workDay;
}

async function ensureWeekIsOpen(change: Change, week: IsoWeek): Promise<void> {
  const timesheet = await change.tx.query.timesheets.findFirst({
    columns: { status: true },
    where: and(
      eq(timesheets.userId, change.actor.id),
      eq(timesheets.isoYear, week.isoYear),
      eq(timesheets.isoWeek, week.isoWeek),
    ),
  });
  if (timesheet !== undefined && timesheet.status !== "open") {
    throw new DomainError("WEEK_LOCKED");
  }
}

async function ensureProjectMember(change: Change, projectId: string): Promise<void> {
  const membership = await change.tx.query.projectMembers.findFirst({
    where: and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, change.actor.id)),
  });
  if (membership === undefined) {
    throw new DomainError("NOT_FOUND");
  }
}

async function closeEntry(change: Change, week: IsoWeek, entry: TimeEntryRow): Promise<void> {
  if (wouldHaveZeroLength(entry.startedAt, change.now)) {
    await change.tx.delete(timeEntries).where(eq(timeEntries.id, entry.id));
    await writeAuditRecord(change, {
      action: "time_entry.discarded",
      entityId: entry.id,
      week,
      oldValue: timeEntryView(entry),
    });
    return;
  }
  const stoppedEntry = onlyRow(
    await change.tx
      .update(timeEntries)
      .set({ endedAt: toDatabaseInstant(change.now) })
      .where(eq(timeEntries.id, entry.id))
      .returning(),
  );
  await writeAuditRecord(change, {
    action: "time_entry.stopped",
    entityId: entry.id,
    week,
    oldValue: timeEntryView(entry),
    newValue: timeEntryView(stoppedEntry),
  });
}

async function closeBreak(change: Change, week: IsoWeek, breakRow: BreakRow): Promise<void> {
  if (wouldHaveZeroLength(breakRow.startedAt, change.now)) {
    await change.tx.delete(breaks).where(eq(breaks.id, breakRow.id));
    await writeAuditRecord(change, {
      action: "break.discarded",
      entityId: breakRow.id,
      week,
      oldValue: breakView(breakRow),
    });
    return;
  }
  const endedBreak = onlyRow(
    await change.tx
      .update(breaks)
      .set({ endedAt: toDatabaseInstant(change.now) })
      .where(eq(breaks.id, breakRow.id))
      .returning(),
  );
  await writeAuditRecord(change, {
    action: "break.ended",
    entityId: breakRow.id,
    week,
    oldValue: breakView(breakRow),
    newValue: breakView(endedBreak),
  });
}

async function closeWorkDay(change: Change, week: IsoWeek, workDay: WorkDayRow): Promise<void> {
  if (wouldHaveZeroLength(workDay.clockedInAt, change.now)) {
    await change.tx.delete(workDays).where(eq(workDays.id, workDay.id));
    await writeAuditRecord(change, {
      action: "work_day.discarded",
      entityId: workDay.id,
      week,
      oldValue: workDayView(workDay),
    });
    return;
  }
  const closedWorkDay = onlyRow(
    await change.tx
      .update(workDays)
      .set({ clockedOutAt: toDatabaseInstant(change.now) })
      .where(eq(workDays.id, workDay.id))
      .returning(),
  );
  await writeAuditRecord(change, {
    action: "work_day.clocked_out",
    entityId: workDay.id,
    week,
    oldValue: workDayView(workDay),
    newValue: workDayView(closedWorkDay),
  });
}

async function stopRunningEntry(change: Change, week: IsoWeek, workDayId: string): Promise<void> {
  const runningEntry = await findRunningEntry(change.tx, workDayId);
  if (runningEntry !== undefined) {
    await closeEntry(change, week, runningEntry);
  }
}

async function endRunningBreak(change: Change, week: IsoWeek, workDayId: string): Promise<void> {
  const runningBreak = await findRunningBreak(change.tx, workDayId);
  if (runningBreak !== undefined) {
    await closeBreak(change, week, runningBreak);
  }
}

async function entryTarget(
  change: Change,
  request: StartTimerRequest,
): Promise<{ projectId: string | null; category: EntryCategory | null }> {
  if ("projectId" in request) {
    await ensureProjectMember(change, request.projectId);
    return { projectId: request.projectId, category: null };
  }
  return { projectId: null, category: request.category };
}

export async function getToday(db: Database, clock: Clock, actor: User): Promise<Today> {
  ensureCanRecordTime(actor);
  return db.transaction((tx) => loadToday(tx, actor.id, cutToMinute(clock.now())), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}

export async function clockIn(db: Database, clock: Clock, actor: User): Promise<Today> {
  return recordTime(db, clock, actor, async (change) => {
    if ((await findOpenWorkDay(change.tx, actor.id)) !== undefined) {
      throw new DomainError("ALREADY_CLOCKED_IN");
    }
    const week = isoWeekOf(localDateOf(change.now));
    await ensureWeekIsOpen(change, week);
    const workDay = onlyRow(
      await change.tx
        .insert(workDays)
        .values({ userId: actor.id, clockedInAt: toDatabaseInstant(change.now) })
        .returning(),
    );
    await writeAuditRecord(change, {
      action: "work_day.clocked_in",
      entityId: workDay.id,
      week,
      newValue: workDayView(workDay),
    });
  });
}

export async function clockOut(db: Database, clock: Clock, actor: User): Promise<Today> {
  return recordTime(db, clock, actor, async (change) => {
    const workDay = await requireOpenWorkDay(change, "NOT_CLOCKED_IN");
    const week = weekOfWorkDay(workDay);
    await stopRunningEntry(change, week, workDay.id);
    await endRunningBreak(change, week, workDay.id);
    await closeWorkDay(change, week, workDay);
  });
}

export async function startTimer(
  db: Database,
  clock: Clock,
  actor: User,
  request: StartTimerRequest,
): Promise<Today> {
  return recordTime(db, clock, actor, async (change) => {
    const workDay = await requireOpenWorkDay(change, "NOT_CLOCKED_IN");
    const week = weekOfWorkDay(workDay);
    await ensureWeekIsOpen(change, week);
    const target = await entryTarget(change, request);
    await endRunningBreak(change, week, workDay.id);
    await stopRunningEntry(change, week, workDay.id);
    const entry = onlyRow(
      await change.tx
        .insert(timeEntries)
        .values({
          userId: actor.id,
          workDayId: workDay.id,
          ...target,
          startedAt: toDatabaseInstant(change.now),
        })
        .returning(),
    );
    await writeAuditRecord(change, {
      action: "time_entry.started",
      entityId: entry.id,
      week,
      newValue: timeEntryView(entry),
    });
  });
}

export async function stopTimer(db: Database, clock: Clock, actor: User): Promise<Today> {
  return recordTime(db, clock, actor, async (change) => {
    const workDay = await requireOpenWorkDay(change, "NO_RUNNING_TIMER");
    const runningEntry = await findRunningEntry(change.tx, workDay.id);
    if (runningEntry === undefined) {
      throw new DomainError("NO_RUNNING_TIMER");
    }
    await closeEntry(change, weekOfWorkDay(workDay), runningEntry);
  });
}

export async function startBreak(db: Database, clock: Clock, actor: User): Promise<Today> {
  return recordTime(db, clock, actor, async (change) => {
    const workDay = await requireOpenWorkDay(change, "NOT_CLOCKED_IN");
    const week = weekOfWorkDay(workDay);
    await ensureWeekIsOpen(change, week);
    if ((await findRunningBreak(change.tx, workDay.id)) !== undefined) {
      throw new DomainError("BREAK_ALREADY_RUNNING");
    }
    await stopRunningEntry(change, week, workDay.id);
    const breakRow = onlyRow(
      await change.tx
        .insert(breaks)
        .values({
          userId: actor.id,
          workDayId: workDay.id,
          startedAt: toDatabaseInstant(change.now),
        })
        .returning(),
    );
    await writeAuditRecord(change, {
      action: "break.started",
      entityId: breakRow.id,
      week,
      newValue: breakView(breakRow),
    });
  });
}

export async function endBreak(db: Database, clock: Clock, actor: User): Promise<Today> {
  return recordTime(db, clock, actor, async (change) => {
    const workDay = await requireOpenWorkDay(change, "NO_RUNNING_BREAK");
    const runningBreak = await findRunningBreak(change.tx, workDay.id);
    if (runningBreak === undefined) {
      throw new DomainError("NO_RUNNING_BREAK");
    }
    await closeBreak(change, weekOfWorkDay(workDay), runningBreak);
  });
}
