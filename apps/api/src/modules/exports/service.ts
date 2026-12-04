import {
  dayBreakdown,
  formatDuration,
  formatLocalTime,
  minutesBetween,
  monthBounds,
  netMinutes,
  Temporal,
  type ApprovedHoursQuery,
  type EntryCategory,
  type IsoWeek,
  type TimeSpan,
  type User,
  type WorkDayTimes,
} from "@time-tracking/shared";
import { and, asc, eq, gte, lt, or } from "drizzle-orm";
import { ensureAllowed } from "../../authorization/ensure-allowed";
import { canExport } from "../../authorization/policies";
import type { Database, Transaction } from "../../db/client";
import { fromDatabaseInstant, toDatabaseInstant } from "../../db/instants";
import { projects, timesheets, users, workDays } from "../../db/schema";
import type { TimeEntryRow, WorkDayRow } from "../../time-data/views";
import { dateOfWorkDay, weekOfWorkDay } from "../../time-data/week";
import {
  loadContentsOfWorkDays,
  type WorkDayWithContents,
} from "../../time-data/work-days-of-week";
import { toCsv } from "./csv";

const CSV_HEADER = ["Employee", "Date", "Project or category", "Start", "End", "Break", "Net"];
const CATEGORY_LABELS: Record<EntryCategory, string> = { general: "General", meeting: "Meeting" };
const UNASSIGNED_LABEL = "Unassigned";
// Without it, Excel reads the file in the local code page and breaks names like "Jürgen".
const BYTE_ORDER_MARK = "\uFEFF";

type WorkDayOfEmployee = { workDay: WorkDayRow; employeeName: string };
type BookedSpan = { label: string; span: TimeSpan };

function weekKey(userId: string, week: IsoWeek): string {
  return `${userId}/${String(week.isoYear)}/${String(week.isoWeek)}`;
}

// A submitted week has no open work day and a locked week cannot get one, so approved time has ended.
function endedSpan(start: Date, end: Date | null): TimeSpan {
  if (end === null) {
    throw new Error("An approved week holds a record that is still running.");
  }
  return { start: fromDatabaseInstant(start), end: fromDatabaseInstant(end) };
}

// O-24: a work day and everything in it belong to the month of its clock-in.
async function loadWorkDaysOfMonth(
  tx: Transaction,
  month: Temporal.PlainYearMonth,
): Promise<WorkDayOfEmployee[]> {
  const bounds = monthBounds(month);
  return tx
    .select({ workDay: workDays, employeeName: users.name })
    .from(workDays)
    .innerJoin(users, eq(users.id, workDays.userId))
    .where(
      and(
        gte(workDays.clockedInAt, toDatabaseInstant(bounds.start)),
        lt(workDays.clockedInAt, toDatabaseInstant(bounds.end)),
      ),
    )
    .orderBy(asc(users.name), asc(users.id), asc(workDays.clockedInAt));
}

function distinctWeeksOf(workDaysOfMonth: WorkDayOfEmployee[]): IsoWeek[] {
  const weeksByName = new Map<string, IsoWeek>();
  for (const { workDay } of workDaysOfMonth) {
    const week = weekOfWorkDay(workDay);
    weeksByName.set(`${String(week.isoYear)}-W${String(week.isoWeek)}`, week);
  }
  return [...weeksByName.values()];
}

async function loadApprovedWeekKeys(
  tx: Transaction,
  workDaysOfMonth: WorkDayOfEmployee[],
): Promise<Set<string>> {
  const weekConditions = distinctWeeksOf(workDaysOfMonth).map((week) =>
    and(eq(timesheets.isoYear, week.isoYear), eq(timesheets.isoWeek, week.isoWeek)),
  );
  const approvedWeeks = await tx
    .select({ userId: timesheets.userId, isoYear: timesheets.isoYear, isoWeek: timesheets.isoWeek })
    .from(timesheets)
    .where(and(eq(timesheets.status, "approved"), or(...weekConditions)));
  return new Set(approvedWeeks.map((week) => weekKey(week.userId, week)));
}

async function loadProjectNames(tx: Transaction): Promise<Map<string, string>> {
  const rows = await tx.select({ id: projects.id, name: projects.name }).from(projects);
  return new Map(rows.map((row) => [row.id, row.name]));
}

function bookingLabel(entry: TimeEntryRow, projectNames: Map<string, string>): string {
  if (entry.category !== null) {
    return CATEGORY_LABELS[entry.category];
  }
  const projectName = entry.projectId === null ? undefined : projectNames.get(entry.projectId);
  if (projectName === undefined) {
    throw new Error(`Time entry ${entry.id} has neither a project nor a category.`);
  }
  return projectName;
}

function csvRow(
  employeeName: string,
  date: Temporal.PlainDate,
  booked: BookedSpan,
  breaks: readonly TimeSpan[],
): string[] {
  const rowNetMinutes = netMinutes(booked.span, breaks);
  const breakMinutes = minutesBetween(booked.span.start, booked.span.end) - rowNetMinutes;
  return [
    employeeName,
    date.toString(),
    booked.label,
    formatLocalTime(booked.span.start),
    formatLocalTime(booked.span.end),
    formatDuration(breakMinutes),
    formatDuration(rowNetMinutes),
  ];
}

// O-16: one row per entry and one per stretch that no entry covers, in the order they happened.
function csvRowsOfWorkDay(
  item: WorkDayWithContents & { employeeName: string },
  projectNames: Map<string, string>,
): string[][] {
  const entries = item.entries.map((entry) => ({
    key: entry.id,
    label: bookingLabel(entry, projectNames),
    span: endedSpan(entry.startedAt, entry.endedAt),
  }));
  const times: WorkDayTimes = {
    span: endedSpan(item.workDay.clockedInAt, item.workDay.clockedOutAt),
    breaks: item.breaks.map((breakRow) => endedSpan(breakRow.startedAt, breakRow.endedAt)),
    entries,
  };
  const unassigned = dayBreakdown([times]).unassignedSpans.map((span) => ({
    label: UNASSIGNED_LABEL,
    span,
  }));
  const bookedInOrder = [...entries, ...unassigned].sort((first, second) =>
    Temporal.Instant.compare(first.span.start, second.span.start),
  );
  const date = dateOfWorkDay(item.workDay);
  return bookedInOrder.map((booked) => csvRow(item.employeeName, date, booked, times.breaks));
}

// Work days come ordered by employee and clock-in, and rows by start,
// so the rows are ordered by employee, date and start.
async function loadApprovedHoursRows(
  tx: Transaction,
  month: Temporal.PlainYearMonth,
): Promise<string[][]> {
  const workDaysOfMonth = await loadWorkDaysOfMonth(tx, month);
  if (workDaysOfMonth.length === 0) {
    return [];
  }
  const approvedWeekKeys = await loadApprovedWeekKeys(tx, workDaysOfMonth);
  // O-7: only the days of this month whose ISO week is approved for that employee.
  const approvedWorkDays = workDaysOfMonth.filter(({ workDay }) =>
    approvedWeekKeys.has(weekKey(workDay.userId, weekOfWorkDay(workDay))),
  );
  const workDaysWithContents = await loadContentsOfWorkDays(tx, approvedWorkDays);
  const projectNames = await loadProjectNames(tx);
  return workDaysWithContents.flatMap((item) => csvRowsOfWorkDay(item, projectNames));
}

export async function exportApprovedHours(
  db: Database,
  actor: User,
  query: ApprovedHoursQuery,
): Promise<string> {
  ensureAllowed(canExport(actor));
  const month = Temporal.PlainYearMonth.from(query.month);
  const rows = await db.transaction((tx) => loadApprovedHoursRows(tx, month), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
  return BYTE_ORDER_MARK + toCsv([CSV_HEADER, ...rows]);
}
