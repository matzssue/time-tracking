import { Temporal } from "temporal-polyfill";
import { minutesBetween, type TimeSpan } from "./instants";

export type WorkDayTimes = {
  span: TimeSpan;
  breaks: readonly TimeSpan[];
  entries: readonly { key: string; span: TimeSpan }[];
};

export type UnassignedSpan = TimeSpan & { minutes: number };

export type DayBreakdown = {
  netMinutes: number;
  minutesByKey: Record<string, number>;
  unassignedMinutes: number;
  unassignedSpans: UnassignedSpan[];
};

function earlier(first: Temporal.Instant, second: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(first, second) <= 0 ? first : second;
}

function later(first: Temporal.Instant, second: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(first, second) >= 0 ? first : second;
}

function overlapMinutes(first: TimeSpan, second: TimeSpan): number {
  const overlapStart = later(first.start, second.start);
  const overlapEnd = earlier(first.end, second.end);
  if (Temporal.Instant.compare(overlapStart, overlapEnd) >= 0) {
    return 0;
  }
  return minutesBetween(overlapStart, overlapEnd);
}

export function netMinutes(span: TimeSpan, breaks: readonly TimeSpan[]): number {
  let breakMinutes = 0;
  for (const breakSpan of breaks) {
    breakMinutes += overlapMinutes(span, breakSpan);
  }
  return minutesBetween(span.start, span.end) - breakMinutes;
}

function uncoveredSpans(span: TimeSpan, coveringSpans: readonly TimeSpan[]): TimeSpan[] {
  const sortedSpans = [...coveringSpans].sort((first, second) =>
    Temporal.Instant.compare(first.start, second.start),
  );
  const gaps: TimeSpan[] = [];
  let gapStart = span.start;
  for (const covering of sortedSpans) {
    if (Temporal.Instant.compare(gapStart, covering.start) < 0) {
      gaps.push({ start: gapStart, end: covering.start });
    }
    gapStart = covering.end;
  }
  if (Temporal.Instant.compare(gapStart, span.end) < 0) {
    gaps.push({ start: gapStart, end: span.end });
  }
  return gaps;
}

export function dayBreakdown(workDays: readonly WorkDayTimes[]): DayBreakdown {
  let totalNetMinutes = 0;
  const minutesByKey = new Map<string, number>();
  let unassignedMinutes = 0;
  const unassignedSpans: UnassignedSpan[] = [];

  const workDaysInOrder = [...workDays].sort((first, second) =>
    Temporal.Instant.compare(first.span.start, second.span.start),
  );

  for (const workDay of workDaysInOrder) {
    totalNetMinutes += netMinutes(workDay.span, workDay.breaks);

    for (const entry of workDay.entries) {
      const entryMinutes = netMinutes(entry.span, workDay.breaks);
      minutesByKey.set(entry.key, (minutesByKey.get(entry.key) ?? 0) + entryMinutes);
    }

    const entrySpans = workDay.entries.map((entry) => entry.span);
    for (const gap of uncoveredSpans(workDay.span, entrySpans)) {
      const gapMinutes = netMinutes(gap, workDay.breaks);
      if (gapMinutes > 0) {
        unassignedMinutes += gapMinutes;
        unassignedSpans.push({ ...gap, minutes: gapMinutes });
      }
    }
  }

  return {
    netMinutes: totalNetMinutes,
    minutesByKey: Object.fromEntries(minutesByKey),
    unassignedMinutes,
    unassignedSpans,
  };
}
