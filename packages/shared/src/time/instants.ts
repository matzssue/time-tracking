import { Temporal } from "temporal-polyfill";

export type TimeSpan = { start: Temporal.Instant; end: Temporal.Instant };

export function cutToMinute(instant: Temporal.Instant): Temporal.Instant {
  return instant.round({ smallestUnit: "minute", roundingMode: "floor" });
}

export function minutesBetween(start: Temporal.Instant, end: Temporal.Instant): number {
  return Math.floor(start.until(end).total("minutes"));
}
