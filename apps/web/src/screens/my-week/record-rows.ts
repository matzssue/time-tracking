import {
  Temporal,
  localDateOf,
  minutesBetween,
  netMinutes,
  type Project,
  type TimeSpan,
  type WeekDay,
} from "@time-tracking/shared";
import { entryLabel } from "../../copy/entry-label";
import { timeOfDayText } from "../../copy/time-text";

type WorkDayRecords = WeekDay["workDays"][number];

export type RecordRow = {
  key: string;
  kind: "work-day" | "break" | "entry";
  label: string;
  startedAt: string;
  timeRange: string;
  durationMinutes: number | null;
};

function endsOnLaterDay(startedAt: string, endedAt: string): boolean {
  const startDate = localDateOf(Temporal.Instant.from(startedAt));
  const endDate = localDateOf(Temporal.Instant.from(endedAt));
  return !startDate.equals(endDate);
}

function timeRangeText(startedAt: string, endedAt: string | null): string {
  if (endedAt === null) {
    return `${timeOfDayText(startedAt)} – now`;
  }
  const laterDayMark = endsOnLaterDay(startedAt, endedAt) ? " (+1)" : "";
  return `${timeOfDayText(startedAt)} – ${timeOfDayText(endedAt)}${laterDayMark}`;
}

function closedSpan(startedAt: string, endedAt: string | null): TimeSpan | null {
  if (endedAt === null) {
    return null;
  }
  return { start: Temporal.Instant.from(startedAt), end: Temporal.Instant.from(endedAt) };
}

function byStartTime(first: RecordRow, second: RecordRow): number {
  return Temporal.Instant.compare(
    Temporal.Instant.from(first.startedAt),
    Temporal.Instant.from(second.startedAt),
  );
}

// Breaks are subtracted from the work day and from every entry they overlap (R-4.3.7, O-19).
export function recordRowsOf(records: WorkDayRecords, projects: readonly Project[]): RecordRow[] {
  const { workDay, breaks, entries } = records;
  const breaksWithSpans = breaks.map((breakRecord) => ({
    breakRecord,
    span: closedSpan(breakRecord.startedAt, breakRecord.endedAt),
  }));
  const breakSpans = breaksWithSpans.flatMap(({ span }) => (span === null ? [] : [span]));

  function netDuration(startedAt: string, endedAt: string | null): number | null {
    const span = closedSpan(startedAt, endedAt);
    return span === null ? null : netMinutes(span, breakSpans);
  }

  const workDayRow: RecordRow = {
    key: workDay.id,
    kind: "work-day",
    label: "Work day",
    startedAt: workDay.clockedInAt,
    timeRange: timeRangeText(workDay.clockedInAt, workDay.clockedOutAt),
    durationMinutes: netDuration(workDay.clockedInAt, workDay.clockedOutAt),
  };
  const breakRows = breaksWithSpans.map(({ breakRecord, span }): RecordRow => ({
    key: breakRecord.id,
    kind: "break",
    label: "Break",
    startedAt: breakRecord.startedAt,
    timeRange: timeRangeText(breakRecord.startedAt, breakRecord.endedAt),
    durationMinutes: span === null ? null : minutesBetween(span.start, span.end),
  }));
  const entryRows = entries.map((entry): RecordRow => ({
    key: entry.id,
    kind: "entry",
    label: entryLabel(entry, projects),
    startedAt: entry.startedAt,
    timeRange: timeRangeText(entry.startedAt, entry.endedAt),
    durationMinutes: netDuration(entry.startedAt, entry.endedAt),
  }));
  return [workDayRow, ...[...entryRows, ...breakRows].sort(byStartTime)];
}
