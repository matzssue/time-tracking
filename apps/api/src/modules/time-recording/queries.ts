import {
  netMinutes,
  type Break,
  type Temporal,
  type TimeEntry,
  type Today,
  type WorkDay,
} from "@time-tracking/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { fromDatabaseInstant } from "../../db/instants";
import { breaks, timeEntries, workDays } from "../../db/schema";

export type WorkDayRow = typeof workDays.$inferSelect;
export type BreakRow = typeof breaks.$inferSelect;
export type TimeEntryRow = typeof timeEntries.$inferSelect;

function isoStringOrNull(instant: Date | null): string | null {
  return instant === null ? null : instant.toISOString();
}

export function workDayView(row: WorkDayRow): WorkDay {
  return {
    id: row.id,
    clockedInAt: row.clockedInAt.toISOString(),
    clockedOutAt: isoStringOrNull(row.clockedOutAt),
  };
}

export function breakView(row: BreakRow): Break {
  return {
    id: row.id,
    workDayId: row.workDayId,
    startedAt: row.startedAt.toISOString(),
    endedAt: isoStringOrNull(row.endedAt),
  };
}

export function timeEntryView(row: TimeEntryRow): TimeEntry {
  return {
    id: row.id,
    workDayId: row.workDayId,
    projectId: row.projectId,
    category: row.category,
    startedAt: row.startedAt.toISOString(),
    endedAt: isoStringOrNull(row.endedAt),
  };
}

export async function findOpenWorkDay(
  tx: Transaction,
  userId: string,
): Promise<WorkDayRow | undefined> {
  return tx.query.workDays.findFirst({
    where: and(eq(workDays.userId, userId), isNull(workDays.clockedOutAt)),
  });
}

export async function findRunningEntry(
  tx: Transaction,
  workDayId: string,
): Promise<TimeEntryRow | undefined> {
  return tx.query.timeEntries.findFirst({
    where: and(eq(timeEntries.workDayId, workDayId), isNull(timeEntries.endedAt)),
  });
}

export async function findRunningBreak(
  tx: Transaction,
  workDayId: string,
): Promise<BreakRow | undefined> {
  return tx.query.breaks.findFirst({
    where: and(eq(breaks.workDayId, workDayId), isNull(breaks.endedAt)),
  });
}

function netMinutesSoFar(
  workDay: WorkDayRow,
  breaksOfWorkDay: BreakRow[],
  now: Temporal.Instant,
): number {
  const workDaySpan = { start: fromDatabaseInstant(workDay.clockedInAt), end: now };
  const breakSpans = breaksOfWorkDay.map((breakRow) => ({
    start: fromDatabaseInstant(breakRow.startedAt),
    end: breakRow.endedAt === null ? now : fromDatabaseInstant(breakRow.endedAt),
  }));
  return netMinutes(workDaySpan, breakSpans);
}

export async function loadToday(
  tx: Transaction,
  userId: string,
  now: Temporal.Instant,
): Promise<Today> {
  const workDay = await findOpenWorkDay(tx, userId);
  if (workDay === undefined) {
    return { workDay: null, runningEntry: null, runningBreak: null, netMinutes: 0 };
  }
  const breaksOfWorkDay = await tx.query.breaks.findMany({
    where: eq(breaks.workDayId, workDay.id),
  });
  const runningBreak = breaksOfWorkDay.find((breakRow) => breakRow.endedAt === null);
  const runningEntry = await findRunningEntry(tx, workDay.id);
  return {
    workDay: workDayView(workDay),
    runningEntry: runningEntry === undefined ? null : timeEntryView(runningEntry),
    runningBreak: runningBreak === undefined ? null : breakView(runningBreak),
    netMinutes: netMinutesSoFar(workDay, breaksOfWorkDay, now),
  };
}
