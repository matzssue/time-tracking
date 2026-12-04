import { describe, expect, it } from "vitest";
import {
  COMPANY_TIME_ZONE,
  Temporal,
  dayBounds,
  isoWeekOf,
  minutesBetween,
  weekBounds,
  weekDates,
  weeksInIsoYear,
  type TimeSpan,
} from "../index";

function berlin(localDateTime: string): Temporal.Instant {
  return Temporal.PlainDateTime.from(localDateTime)
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
}

function date(isoDate: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(isoDate);
}

function spanText(span: TimeSpan): string {
  return `${span.start.toString()} / ${span.end.toString()}`;
}

function datesText(dates: readonly Temporal.PlainDate[]): string[] {
  return dates.map((day) => day.toString());
}

describe("isoWeekOf", () => {
  it.each([
    { day: "2025-12-29", isoYear: 2026, isoWeek: 1 },
    { day: "2026-01-01", isoYear: 2026, isoWeek: 1 },
    { day: "2026-12-28", isoYear: 2026, isoWeek: 53 },
    { day: "2026-12-31", isoYear: 2026, isoWeek: 53 },
    { day: "2027-01-03", isoYear: 2026, isoWeek: 53 },
    { day: "2027-01-04", isoYear: 2027, isoWeek: 1 },
    { day: "2021-01-03", isoYear: 2020, isoWeek: 53 },
  ])("R-4.10.4 $day is in $isoYear-W$isoWeek", ({ day, isoYear, isoWeek }) => {
    expect(isoWeekOf(date(day))).toEqual({ isoYear, isoWeek });
  });
});

describe("weeksInIsoYear", () => {
  it.each([
    { isoYear: 2020, weeks: 53 },
    { isoYear: 2025, weeks: 52 },
    { isoYear: 2026, weeks: 53 },
    { isoYear: 2027, weeks: 52 },
  ])("R-4.10.4 ISO year $isoYear has $weeks weeks", ({ isoYear, weeks }) => {
    expect(weeksInIsoYear(isoYear)).toBe(weeks);
  });
});

describe("weekDates", () => {
  it("R-4.10.4 2026-W01 runs from Monday 2025-12-29 to Sunday 2026-01-04", () => {
    expect(datesText(weekDates({ isoYear: 2026, isoWeek: 1 }))).toEqual([
      "2025-12-29",
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
    ]);
  });

  it("R-4.6.9 2026-W53 runs from Monday 2026-12-28 to Sunday 2027-01-03", () => {
    expect(datesText(weekDates({ isoYear: 2026, isoWeek: 53 }))).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it.each([
    { isoYear: 2027, isoWeek: 53 },
    { isoYear: 2026, isoWeek: 0 },
    { isoYear: 2026, isoWeek: 54 },
  ])("R-4.10.4 throws a RangeError for $isoYear-W$isoWeek, which does not exist", (week) => {
    expect(() => weekDates(week)).toThrow(RangeError);
  });
});

describe("weekBounds", () => {
  it("R-4.6.9 2026-W53 runs from Berlin midnight on 2026-12-28 to Berlin midnight on 2027-01-04", () => {
    expect(spanText(weekBounds({ isoYear: 2026, isoWeek: 53 }))).toBe(
      `${berlin("2026-12-28T00:00").toString()} / ${berlin("2027-01-04T00:00").toString()}`,
    );
  });

  it("R-4.10.4 a week starts where its Monday starts and ends where the next Monday starts", () => {
    const bounds = weekBounds({ isoYear: 2026, isoWeek: 10 });

    expect(bounds.start.toString()).toBe(dayBounds(date("2026-03-02")).start.toString());
    expect(bounds.end.toString()).toBe(dayBounds(date("2026-03-09")).start.toString());
  });

  it("R-4.10.5 the spring-forward week 2026-W13 is one hour shorter than 7 x 24 hours", () => {
    const bounds = weekBounds({ isoYear: 2026, isoWeek: 13 });

    expect(spanText(bounds)).toBe("2026-03-22T23:00:00Z / 2026-03-29T22:00:00Z");
    expect(minutesBetween(bounds.start, bounds.end)).toBe(7 * 24 * 60 - 60);
  });

  it("R-4.10.5 the fall-back week 2026-W43 is one hour longer than 7 x 24 hours", () => {
    const bounds = weekBounds({ isoYear: 2026, isoWeek: 43 });

    expect(spanText(bounds)).toBe("2026-10-18T22:00:00Z / 2026-10-25T23:00:00Z");
    expect(minutesBetween(bounds.start, bounds.end)).toBe(7 * 24 * 60 + 60);
  });
});
