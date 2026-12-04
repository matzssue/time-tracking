import { netMinutes, type Temporal, type Today } from "@time-tracking/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { fromDatabaseInstant } from "../../db/instants";
import { breaks, timeEntries, workDays } from "../../db/schema";
import {
  breakView,
  timeEntryView,
  workDayView,
  type BreakRow,
  type TimeEntryRow,
  type WorkDayRow,
} from "../../time-data/views";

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
