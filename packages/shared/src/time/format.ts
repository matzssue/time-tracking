import type { Temporal } from "temporal-polyfill";
import { COMPANY_TIME_ZONE } from "./company-time-zone";

const minutesPerHour = 60;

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
