import type { Temporal } from "temporal-polyfill";
import { COMPANY_TIME_ZONE } from "./company-time-zone";

const minutesPerHour = 60;

const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const monthNames = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatLocalTime(instant: Temporal.Instant): string {
  return instant
    .toZonedDateTimeISO(COMPANY_TIME_ZONE)
    .toPlainTime()
    .toString({ smallestUnit: "minute" });
}

export function formatDuration(minutes: number): string {
  if (!Number.isInteger(minutes)) {
    throw new RangeError(`Duration ${String(minutes)} is not a whole number of minutes`);
  }
  const sign = minutes < 0 ? "-" : "";
  const absoluteMinutes = Math.abs(minutes);
  const hours = Math.floor(absoluteMinutes / minutesPerHour);
  const minutesOfHour = absoluteMinutes % minutesPerHour;
  return `${sign}${String(hours)}:${String(minutesOfHour).padStart(2, "0")}`;
}

const durationPattern = /^([+-]?)(\d+):([0-5]\d)$/;

// The inverse of formatDuration, with an optional "+" for typed input. Returns null for other text.
export function parseDuration(text: string): number | null {
  const match = durationPattern.exec(text.trim());
  if (match === null) {
    return null;
  }
  const [, sign, hours, minutesOfHour] = match;
  const minutes = Number(hours) * minutesPerHour + Number(minutesOfHour);
  return sign === "-" ? -minutes : minutes;
}

export function formatDayLabel(date: Temporal.PlainDate): string {
  const weekdayName = weekdayNames[date.dayOfWeek - 1] ?? "";
  const monthName = monthNames[date.month - 1] ?? "";
  return `${weekdayName} ${String(date.day)} ${monthName}`;
}
