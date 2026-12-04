import {
  Temporal,
  localDateOf,
  minutesBetween,
  netMinutes,
  type Break,
  type Project,
  type TimeEntry,
  type TimeSpan,
  type WeekDay,
  type WorkDay,
} from "@time-tracking/shared";
import { entryLabel } from "../../copy/entry-label";
import { timeOfDayText } from "../../copy/time-text";

type WorkDayRecords = WeekDay["workDays"][number];

export type RowRecord =
  | { kind: "work-day"; workDay: WorkDay; hasBreaksOrEntries: boolean }
  | { kind: "break"; workDay: WorkDay; breakRecord: Break }
  | { kind: "entry"; workDay: WorkDay; entry: TimeEntry };

export type RecordRow = {
  key: string;
  record: RowRecord;
  isRunning: boolean;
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
    record: { kind: "work-day", workDay, hasBreaksOrEntries: breaks.length + entries.length > 0 },
    isRunning: workDay.clockedOutAt === null,
    label: "Work day",
    startedAt: workDay.clockedInAt,
    timeRange: timeRangeText(workDay.clockedInAt, workDay.clockedOutAt),
    durationMinutes: netDuration(workDay.clockedInAt, workDay.clockedOutAt),
  };
  const breakRows = breaksWithSpans.map(({ breakRecord, span }): RecordRow => ({
    key: breakRecord.id,
    record: { kind: "break", workDay, breakRecord },
    isRunning: breakRecord.endedAt === null,
    label: "Break",
    startedAt: breakRecord.startedAt,
    timeRange: timeRangeText(breakRecord.startedAt, breakRecord.endedAt),
    durationMinutes: span === null ? null : minutesBetween(span.start, span.end),
  }));
  const entryRows = entries.map((entry): RecordRow => ({
    key: entry.id,
    record: { kind: "entry", workDay, entry },
    isRunning: entry.endedAt === null,
    label: entryLabel(entry, projects),
    startedAt: entry.startedAt,
    timeRange: timeRangeText(entry.startedAt, entry.endedAt),
    durationMinutes: netDuration(entry.startedAt, entry.endedAt),
  }));
  return [workDayRow, ...[...entryRows, ...breakRows].sort(byStartTime)];
}
