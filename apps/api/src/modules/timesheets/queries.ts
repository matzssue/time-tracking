import {
  dailyTargetMinutes,
  dayBreakdown,
  localDateOf,
  MANUAL_CHANGE_ACTIONS,
  type Temporal,
  weekBounds,
  weekDates,
  type AuditRecord,
  type IsoWeek,
  type ProjectTotal,
  type TimesheetWeek,
  type TimeSpan,
  type WeekDay,
  type WorkDayTimes,
  type WorkModel,
} from "@time-tracking/shared";
import { and, asc, eq, gte, inArray, isNull, lt, type SQL } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { fromDatabaseDate, fromDatabaseInstant, toDatabaseInstant } from "../../db/instants";
import {
  auditLog,
  breaks,
  timeEntries,
  timesheets,
  users,
  workDays,
  workModels,
} from "../../db/schema";
import {
  breakView,
  timeEntryView,
  workDayView,
  type BreakRow,
  type TimeEntryRow,
  type WorkDayRow,
} from "../../time-data/views";

export type TimesheetRow = typeof timesheets.$inferSelect;

type WorkDayWithContents = { workDay: WorkDayRow; breaks: BreakRow[]; entries: TimeEntryRow[] };

export type WeekTimes = {
  days: WeekDay[];
  totalsByProject: ProjectTotal[];
  unassignedMinutes: number;
  targetMinutes: number;
  actualMinutes: number;
};

export async function findTimesheet(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<TimesheetRow | undefined> {
  return tx.query.timesheets.findFirst({
    where: and(
      eq(timesheets.userId, ownerId),
      eq(timesheets.isoYear, week.isoYear),
      eq(timesheets.isoWeek, week.isoWeek),
    ),
  });
}

// O-24: a work day belongs to the week of its clock-in, so the week selects work days by clocked_in_at.
function workDaysClockedInDuring(ownerId: string, week: IsoWeek): SQL | undefined {
  const bounds = weekBounds(week);
  return and(
    eq(workDays.userId, ownerId),
    gte(workDays.clockedInAt, toDatabaseInstant(bounds.start)),
    lt(workDays.clockedInAt, toDatabaseInstant(bounds.end)),
  );
}

export async function hasOpenWorkDay(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<boolean> {
  const openWorkDay = await tx.query.workDays.findFirst({
    columns: { id: true },
    where: and(workDaysClockedInDuring(ownerId, week), isNull(workDays.clockedOutAt)),
  });
  return openWorkDay !== undefined;
}

async function loadWorkDaysOfWeek(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<WorkDayWithContents[]> {
  const workDayRows = await tx.query.workDays.findMany({
    where: workDaysClockedInDuring(ownerId, week),
    orderBy: asc(workDays.clockedInAt),
  });
  if (workDayRows.length === 0) {
    return [];
  }
  const workDayIds = workDayRows.map((workDay) => workDay.id);
  const breakRows = await tx.query.breaks.findMany({
    where: inArray(breaks.workDayId, workDayIds),
    orderBy: asc(breaks.startedAt),
  });
  const entryRows = await tx.query.timeEntries.findMany({
    where: inArray(timeEntries.workDayId, workDayIds),
    orderBy: asc(timeEntries.startedAt),
  });
  return workDayRows.map((workDay) => ({
    workDay,
    breaks: breakRows.filter((breakRow) => breakRow.workDayId === workDay.id),
    entries: entryRows.filter((entry) => entry.workDayId === workDay.id),
  }));
}

async function loadWorkModels(tx: Transaction, ownerId: string): Promise<WorkModel[]> {
  const rows = await tx.query.workModels.findMany({ where: eq(workModels.userId, ownerId) });
  return rows.map((row) => ({
    validFrom: fromDatabaseDate(row.validFrom),
    weeklyMinutes: row.weeklyMinutes,
    workingWeekdays: row.workingWeekdays,
  }));
}

function spanUntilNow(start: Date, end: Date | null, now: Temporal.Instant): TimeSpan {
  return {
    start: fromDatabaseInstant(start),
    end: end === null ? now : fromDatabaseInstant(end),
  };
}

// Entries are keyed by their id, so the breakdown gives each entry's net minutes.
function workDayTimes(item: WorkDayWithContents, now: Temporal.Instant): WorkDayTimes {
  return {
    span: spanUntilNow(item.workDay.clockedInAt, item.workDay.clockedOutAt, now),
    breaks: item.breaks.map((breakRow) => spanUntilNow(breakRow.startedAt, breakRow.endedAt, now)),
    entries: item.entries.map((entry) => ({
      key: entry.id,
      span: spanUntilNow(entry.startedAt, entry.endedAt, now),
    })),
  };
}

function addToProjectTotal(
  totals: Map<string | null, ProjectTotal>,
  entry: TimeEntryRow,
  minutes: number,
): void {
  const bookingKey = entry.projectId ?? entry.category;
  const total = totals.get(bookingKey) ?? {
    projectId: entry.projectId,
    category: entry.category,
    minutes: 0,
  };
  total.minutes += minutes;
  totals.set(bookingKey, total);
}

function isClockedInOn(item: WorkDayWithContents, date: Temporal.PlainDate): boolean {
  return localDateOf(fromDatabaseInstant(item.workDay.clockedInAt)).equals(date);
}

function calculateWeekTimes(
  week: IsoWeek,
  workDaysOfWeek: WorkDayWithContents[],
  workModelsOfOwner: WorkModel[],
  now: Temporal.Instant,
): WeekTimes {
  const totals = new Map<string | null, ProjectTotal>();
  let unassignedMinutes = 0;
  let targetMinutes = 0;
  let actualMinutes = 0;

  const days = weekDates(week).map((date): WeekDay => {
    const workDaysOfDate = workDaysOfWeek.filter((item) => isClockedInOn(item, date));
    const breakdown = dayBreakdown(workDaysOfDate.map((item) => workDayTimes(item, now)));
    for (const entry of workDaysOfDate.flatMap((item) => item.entries)) {
      addToProjectTotal(totals, entry, breakdown.minutesByKey[entry.id] ?? 0);
    }
    const dayTargetMinutes = dailyTargetMinutes(date, workModelsOfOwner);
    unassignedMinutes += breakdown.unassignedMinutes;
    targetMinutes += dayTargetMinutes;
    actualMinutes += breakdown.netMinutes;
    return {
      date: date.toString(),
      workDays: workDaysOfDate.map((item) => ({
        workDay: workDayView(item.workDay),
        breaks: item.breaks.map(breakView),
        entries: item.entries.map(timeEntryView),
      })),
      netMinutes: breakdown.netMinutes,
      targetMinutes: dayTargetMinutes,
    };
  });

  return {
    days,
    totalsByProject: [...totals.values()],
    unassignedMinutes,
    targetMinutes,
    actualMinutes,
  };
}

// An open work day and a running entry or break count up to now.
export async function loadWeekTimes(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
  now: Temporal.Instant,
): Promise<WeekTimes> {
  const workDaysOfWeek = await loadWorkDaysOfWeek(tx, ownerId, week);
  const workModelsOfOwner = await loadWorkModels(tx, ownerId);
  return calculateWeekTimes(week, workDaysOfWeek, workModelsOfOwner, now);
}

async function loadManualChanges(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<AuditRecord[]> {
  const rows = await tx
    .select({
      id: auditLog.id,
      occurredAt: auditLog.occurredAt,
      actorId: users.id,
      actorName: users.name,
      action: auditLog.action,
      entityId: auditLog.entityId,
      oldValue: auditLog.oldValue,
      newValue: auditLog.newValue,
      reason: auditLog.reason,
    })
    .from(auditLog)
    .innerJoin(users, eq(users.id, auditLog.actorId))
    .where(
      and(
        eq(auditLog.subjectUserId, ownerId),
        eq(auditLog.isoYear, week.isoYear),
        eq(auditLog.isoWeek, week.isoWeek),
        inArray(auditLog.action, MANUAL_CHANGE_ACTIONS),
      ),
    )
    .orderBy(asc(auditLog.id));
  return rows.map((row) => ({
    id: row.id,
    occurredAt: row.occurredAt.toISOString(),
    actor: { id: row.actorId, name: row.actorName },
    action: row.action,
    entityId: row.entityId,
    oldValue: row.oldValue,
    newValue: row.newValue,
    reason: row.reason,
  }));
}

// O-15: an approved week shows the totals saved at approval, not a new calculation.
function savedOrCalculatedTotals(
  timesheet: TimesheetRow | undefined,
  times: WeekTimes,
): { targetMinutes: number; actualMinutes: number } {
  if (
    timesheet === undefined ||
    timesheet.targetMinutes === null ||
    timesheet.actualMinutes === null
  ) {
    return { targetMinutes: times.targetMinutes, actualMinutes: times.actualMinutes };
  }
  return { targetMinutes: timesheet.targetMinutes, actualMinutes: timesheet.actualMinutes };
}

function isoStringOrNull(instant: Date | null | undefined): string | null {
  return instant === null || instant === undefined ? null : instant.toISOString();
}

export async function loadTimesheetWeek(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
  now: Temporal.Instant,
): Promise<TimesheetWeek> {
  const timesheet = await findTimesheet(tx, ownerId, week);
  const times = await loadWeekTimes(tx, ownerId, week, now);
  const { targetMinutes, actualMinutes } = savedOrCalculatedTotals(timesheet, times);
  return {
    userId: ownerId,
    isoYear: week.isoYear,
    isoWeek: week.isoWeek,
    status: timesheet?.status ?? "open",
    submittedAt: isoStringOrNull(timesheet?.submittedAt),
    decidedAt: isoStringOrNull(timesheet?.decidedAt),
    rejectionComment: timesheet?.rejectionComment ?? null,
    days: times.days,
    totalsByProject: times.totalsByProject,
    unassignedMinutes: times.unassignedMinutes,
    targetMinutes,
    actualMinutes,
    differenceMinutes: actualMinutes - targetMinutes,
    manualChanges: await loadManualChanges(tx, ownerId, week),
  };
}
