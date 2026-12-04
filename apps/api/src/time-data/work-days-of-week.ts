import {
  weekBounds,
  type IsoWeek,
  type Temporal,
  type TimeSpan,
  type WorkDayTimes,
} from "@time-tracking/shared";
import { and, asc, eq, gte, inArray, lt, type SQL } from "drizzle-orm";
import type { Transaction } from "../db/client";
import { fromDatabaseInstant, toDatabaseInstant } from "../db/instants";
import { breaks, timeEntries, workDays } from "../db/schema";
import type { BreakRow, TimeEntryRow, WorkDayRow } from "./views";

type WorkDayContents = { breaks: BreakRow[]; entries: TimeEntryRow[] };

export type WorkDayWithContents = { workDay: WorkDayRow } & WorkDayContents;

// O-24: a work day belongs to the week of its clock-in, so the week selects work days by clocked_in_at.
export function workDaysClockedInDuring(ownerId: string, week: IsoWeek): SQL | undefined {
  const bounds = weekBounds(week);
  return and(
    eq(workDays.userId, ownerId),
    gte(workDays.clockedInAt, toDatabaseInstant(bounds.start)),
    lt(workDays.clockedInAt, toDatabaseInstant(bounds.end)),
  );
}

export async function loadWorkDaysOfWeek(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<WorkDayWithContents[]> {
  const workDayRows = await tx.query.workDays.findMany({
    where: workDaysClockedInDuring(ownerId, week),
    orderBy: asc(workDays.clockedInAt),
  });
  return loadContentsOfWorkDays(
    tx,
    workDayRows.map((workDay) => ({ workDay })),
  );
}

// O-24: breaks and entries are loaded by their work day, never by their own times.
// Each row keeps its other fields, so a caller can carry, for example, the employee's name along.
export async function loadContentsOfWorkDays<Row extends { workDay: WorkDayRow }>(
  tx: Transaction,
  rows: Row[],
): Promise<(Row & WorkDayContents)[]> {
  if (rows.length === 0) {
    return [];
  }
  const workDayIds = rows.map((row) => row.workDay.id);
  const breakRows = await tx.query.breaks.findMany({
    where: inArray(breaks.workDayId, workDayIds),
    orderBy: asc(breaks.startedAt),
  });
  const entryRows = await tx.query.timeEntries.findMany({
    where: inArray(timeEntries.workDayId, workDayIds),
    orderBy: asc(timeEntries.startedAt),
  });
  return rows.map((row) => ({
    ...row,
    breaks: breakRows.filter((breakRow) => breakRow.workDayId === row.workDay.id),
    entries: entryRows.filter((entry) => entry.workDayId === row.workDay.id),
  }));
}

function spanUntilNow(start: Date, end: Date | null, now: Temporal.Instant): TimeSpan {
  return {
    start: fromDatabaseInstant(start),
    end: end === null ? now : fromDatabaseInstant(end),
  };
}

// Entries are keyed by their id, so the breakdown gives each entry's net minutes.
export function workDayTimes(item: WorkDayWithContents, now: Temporal.Instant): WorkDayTimes {
  return {
    span: spanUntilNow(item.workDay.clockedInAt, item.workDay.clockedOutAt, now),
    breaks: item.breaks.map((breakRow) => spanUntilNow(breakRow.startedAt, breakRow.endedAt, now)),
    entries: item.entries.map((entry) => ({
      key: entry.id,
      span: spanUntilNow(entry.startedAt, entry.endedAt, now),
    })),
  };
}
