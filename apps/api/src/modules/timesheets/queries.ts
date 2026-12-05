import {
  dailyTargetMinutes,
  dayBreakdown,
  MANUAL_CHANGE_ACTIONS,
  type Temporal,
  weekDates,
  type AuditRecord,
  type IsoWeek,
  type ProjectTotal,
  type TimesheetWeek,
  type UnassignedStretch,
  type WeekDay,
  type WorkModel,
} from "@time-tracking/shared";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { loadProjectsByIds, projectIdsOfAuditRecords } from "../../audit/audit-projects";
import { auditRecordColumns, auditRecordView } from "../../audit/audit-record-view";
import type { Transaction } from "../../db/client";
import { fromDatabaseDate } from "../../db/instants";
import { auditLog, users, workDays, workModels } from "../../db/schema";
import {
  breakView,
  isoStringOrNull,
  timeEntryView,
  workDayView,
  type TimeEntryRow,
} from "../../time-data/views";
import { dateOfWorkDay, findTimesheet, type TimesheetRow } from "../../time-data/week";
import {
  loadWorkDaysOfWeek,
  workDaysClockedInDuring,
  workDayTimes,
  type WorkDayWithContents,
} from "../../time-data/work-days-of-week";

export type WeekTimes = {
  days: WeekDay[];
  totalsByProject: ProjectTotal[];
  unassignedMinutes: number;
  targetMinutes: number;
  actualMinutes: number;
};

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

async function loadWorkModels(tx: Transaction, ownerId: string): Promise<WorkModel[]> {
  const rows = await tx.query.workModels.findMany({ where: eq(workModels.userId, ownerId) });
  return rows.map((row) => ({
    validFrom: fromDatabaseDate(row.validFrom),
    weeklyMinutes: row.weeklyMinutes,
    workingWeekdays: row.workingWeekdays,
  }));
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
  return dateOfWorkDay(item.workDay).equals(date);
}

function isoStringOf(instant: Temporal.Instant): string {
  return instant.toString({ fractionalSecondDigits: 3 });
}

// O-3: an open work day counts up to now, so a stretch that ends now is still running.
function unassignedStretchesOf(
  item: WorkDayWithContents,
  now: Temporal.Instant,
): UnassignedStretch[] {
  const isOpen = item.workDay.clockedOutAt === null;
  return dayBreakdown([workDayTimes(item, now)]).unassignedSpans.map((span) => ({
    startedAt: isoStringOf(span.start),
    endedAt: isOpen && span.end.equals(now) ? null : isoStringOf(span.end),
    minutes: span.minutes,
  }));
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
        unassignedStretches: unassignedStretchesOf(item, now),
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
    .select(auditRecordColumns)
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
  return rows.map(auditRecordView);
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

function projectIdsOfTotals(totals: ProjectTotal[]): string[] {
  return totals.flatMap((total) => (total.projectId === null ? [] : [total.projectId]));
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
  const manualChanges = await loadManualChanges(tx, ownerId, week);
  const projectIds = [
    ...projectIdsOfTotals(times.totalsByProject),
    ...projectIdsOfAuditRecords(manualChanges),
  ];
  return {
    userId: ownerId,
    isoYear: week.isoYear,
    isoWeek: week.isoWeek,
    status: timesheet?.status ?? "open",
    submittedAt: timesheet === undefined ? null : isoStringOrNull(timesheet.submittedAt),
    decidedAt: timesheet === undefined ? null : isoStringOrNull(timesheet.decidedAt),
    rejectionComment: timesheet?.rejectionComment ?? null,
    days: times.days,
    totalsByProject: times.totalsByProject,
    projects: await loadProjectsByIds(tx, projectIds),
    unassignedMinutes: times.unassignedMinutes,
    targetMinutes,
    actualMinutes,
    differenceMinutes: actualMinutes - targetMinutes,
    manualChanges,
  };
}
