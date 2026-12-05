import {
  Temporal,
  formatDayLabel,
  formatDuration,
  formatLocalTime,
  localDateOf,
} from "@time-tracking/shared";

export function durationText(minutes: number): string {
  return `${formatDuration(minutes)} h`;
}

export function differenceText(minutes: number): string {
  return minutes > 0 ? `+${durationText(minutes)}` : durationText(minutes);
}

export function dateTimeText(isoInstant: string): string {
  const instant = Temporal.Instant.from(isoInstant);
  return `${formatDayLabel(localDateOf(instant))}, ${formatLocalTime(instant)}`;
}

export function sinceText(isoInstant: string, now: Temporal.Instant): string {
  const instant = Temporal.Instant.from(isoInstant);
  const isToday = localDateOf(instant).equals(localDateOf(now));
  return isToday ? formatLocalTime(instant) : dateTimeText(isoInstant);
}

export function timeOfDayText(isoInstant: string): string {
  return formatLocalTime(Temporal.Instant.from(isoInstant));
}

export function dayText(isoDate: string): string {
  return formatDayLabel(Temporal.PlainDate.from(isoDate));
}

// O-24: a row is listed under its work day's clock-in date, so a time on a later day gets "(+1)".
function timeOnListedDayText(isoInstant: string, listedDate: Temporal.PlainDate): string {
  const instant = Temporal.Instant.from(isoInstant);
  const daysLater = listedDate.until(localDateOf(instant)).days;
  const laterDayMark = daysLater === 0 ? "" : ` (+${String(daysLater)})`;
  return `${formatLocalTime(instant)}${laterDayMark}`;
}

export function timeRangeText(
  listedDate: Temporal.PlainDate,
  startedAt: string,
  endedAt: string | null,
): string {
  const startText = timeOnListedDayText(startedAt, listedDate);
  const endText = endedAt === null ? "now" : timeOnListedDayText(endedAt, listedDate);
  return `${startText} – ${endText}`;
}
