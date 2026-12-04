import {
  Temporal,
  minutesBetween,
  netMinutes,
  type Break,
  type TimesheetWeek,
  type Today,
  type WorkDay,
} from "@time-tracking/shared";

// The week has the work day's finished breaks; a break that started after the week
// was loaded is only in Today, so the running break always comes from Today.
export function breaksSoFar(today: Today, timesheet: TimesheetWeek): Break[] {
  const openWorkDayId = today.workDay?.id;
  const finishedBreaks = timesheet.days
    .flatMap((day) => day.workDays)
    .filter((records) => records.workDay.id === openWorkDayId)
    .flatMap((records) => records.breaks)
    .filter((breakRecord) => breakRecord.endedAt !== null);
  return today.runningBreak === null ? finishedBreaks : [...finishedBreaks, today.runningBreak];
}

// R-4.3.7: net time = now − clock-in − the breaks so far; a running break counts up to now.
export function liveNetMinutes(
  workDay: WorkDay,
  breaks: readonly Break[],
  now: Temporal.Instant,
): number {
  const breakSpans = breaks.map((breakRecord) => ({
    start: Temporal.Instant.from(breakRecord.startedAt),
    end: breakRecord.endedAt === null ? now : Temporal.Instant.from(breakRecord.endedAt),
  }));
  const workDaySpan = { start: Temporal.Instant.from(workDay.clockedInAt), end: now };
  return Math.max(0, netMinutes(workDaySpan, breakSpans));
}

export function runningMinutesSince(isoInstant: string, now: Temporal.Instant): number {
  return Math.max(0, minutesBetween(Temporal.Instant.from(isoInstant), now));
}
