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
