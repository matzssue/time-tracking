import { Temporal } from "temporal-polyfill";
import { startOfDay } from "./days";
import type { TimeSpan } from "./instants";

export type IsoWeek = { isoYear: number; isoWeek: number };

const daysInWeek = 7;

export function isoWeekOf(date: Temporal.PlainDate): IsoWeek {
  const { yearOfWeek, weekOfYear } = date;
  // Temporal leaves these undefined only for calendars without weeks; our dates are ISO.
  if (yearOfWeek === undefined || weekOfYear === undefined) {
    throw new RangeError(`${date.toString()} has no ISO week`);
  }
  return { isoYear: yearOfWeek, isoWeek: weekOfYear };
}

export function weeksInIsoYear(isoYear: number): number {
  const lastWeekDate = Temporal.PlainDate.from({ year: isoYear, month: 12, day: 28 });
  return isoWeekOf(lastWeekDate).isoWeek;
}

export function isExistingIsoWeek(week: IsoWeek): boolean {
  return week.isoWeek >= 1 && week.isoWeek <= weeksInIsoYear(week.isoYear);
}

function mondayOf(week: IsoWeek): Temporal.PlainDate {
  if (!isExistingIsoWeek(week)) {
    throw new RangeError(`Week ${String(week.isoYear)}-W${String(week.isoWeek)} does not exist`);
  }
  const dateInFirstWeek = Temporal.PlainDate.from({ year: week.isoYear, month: 1, day: 4 });
  const mondayOfFirstWeek = dateInFirstWeek.subtract({ days: dateInFirstWeek.dayOfWeek - 1 });
  return mondayOfFirstWeek.add({ weeks: week.isoWeek - 1 });
}

export function weekDates(week: IsoWeek): Temporal.PlainDate[] {
  const monday = mondayOf(week);
  const dates: Temporal.PlainDate[] = [];
  for (let dayIndex = 0; dayIndex < daysInWeek; dayIndex++) {
    dates.push(monday.add({ days: dayIndex }));
  }
  return dates;
}

export function weekBounds(week: IsoWeek): TimeSpan {
  const monday = mondayOf(week);
  return { start: startOfDay(monday), end: startOfDay(monday.add({ weeks: 1 })) };
}

export function addIsoWeeks(week: IsoWeek, weeks: number): IsoWeek {
  return isoWeekOf(mondayOf(week).add({ weeks }));
}

export function hasWeekStarted(week: IsoWeek, now: Temporal.Instant): boolean {
  return Temporal.Instant.compare(now, weekBounds(week).start) >= 0;
}
