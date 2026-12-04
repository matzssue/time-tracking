import type { Temporal } from "temporal-polyfill";
import { startOfDay } from "./days";
import type { TimeSpan } from "./instants";

export function monthBounds(month: Temporal.PlainYearMonth): TimeSpan {
  return {
    start: startOfDay(month.toPlainDate({ day: 1 })),
    end: startOfDay(month.add({ months: 1 }).toPlainDate({ day: 1 })),
  };
}
