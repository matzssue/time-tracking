import type { Temporal } from "temporal-polyfill";
import { localDateOf, startOfDay } from "./days";
import type { TimeSpan } from "./instants";

export function monthBounds(month: Temporal.PlainYearMonth): TimeSpan {
  return {
    start: startOfDay(month.toPlainDate({ day: 1 })),
    end: startOfDay(month.add({ months: 1 }).toPlainDate({ day: 1 })),
  };
}

export function previousMonthOf(instant: Temporal.Instant): Temporal.PlainYearMonth {
  return localDateOf(instant).toPlainYearMonth().subtract({ months: 1 });
}
