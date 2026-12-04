import { Temporal } from "temporal-polyfill";
import { COMPANY_TIME_ZONE } from "./company-time-zone";
import type { TimeSpan } from "./instants";

export function localDateOf(instant: Temporal.Instant): Temporal.PlainDate {
  return instant.toZonedDateTimeISO(COMPANY_TIME_ZONE).toPlainDate();
}

export function startOfDay(date: Temporal.PlainDate): Temporal.Instant {
  return date.toZonedDateTime(COMPANY_TIME_ZONE).toInstant();
}

export function dayBounds(date: Temporal.PlainDate): TimeSpan {
  return { start: startOfDay(date), end: startOfDay(dayAfter(date)) };
}

export function dayAfter(date: Temporal.PlainDate): Temporal.PlainDate {
  return date.add({ days: 1 });
}

export function isAfterToday(date: Temporal.PlainDate, now: Temporal.Instant): boolean {
  return Temporal.PlainDate.compare(date, localDateOf(now)) > 0;
}

export function instantAtLocalTime(date: Temporal.PlainDate, localTime: string): Temporal.Instant {
  return date
    .toPlainDateTime(Temporal.PlainTime.from(localTime))
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
}
