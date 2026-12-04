import { describe, expect, it } from "vitest";
import {
  COMPANY_TIME_ZONE,
  Temporal,
  dayBounds,
  isoWeekOf,
  localDateOf,
  minutesBetween,
  type TimeSpan,
} from "../index";

function berlin(localDateTime: string): Temporal.Instant {
  return Temporal.PlainDateTime.from(localDateTime)
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
}

function utc(instant: string): Temporal.Instant {
  return Temporal.Instant.from(instant);
}

function date(isoDate: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(isoDate);
}

function spanText(span: TimeSpan): string {
  return `${span.start.toString()} / ${span.end.toString()}`;
}

describe("localDateOf", () => {
  it("R-4.10.3 gives the Berlin date for an instant that is still the previous day in UTC (winter)", () => {
    expect(localDateOf(berlin("2026-03-02T00:30")).toString()).toBe("2026-03-02");
  });

  it("R-4.10.3 gives the Berlin date for an instant that is still the previous day in UTC (summer)", () => {
    expect(localDateOf(berlin("2026-07-02T01:30")).toString()).toBe("2026-07-02");
  });

  it("R-4.10.3 keeps the last minute before Berlin midnight on the same date", () => {
    expect(localDateOf(berlin("2026-07-01T23:59")).toString()).toBe("2026-07-01");
  });

  it("R-4.10.6 puts the first and the second 02:30 of the fall-back night on 2026-10-25", () => {
    expect(localDateOf(utc("2026-10-25T00:30Z")).toString()).toBe("2026-10-25");
    expect(localDateOf(utc("2026-10-25T01:30Z")).toString()).toBe("2026-10-25");
  });

  it("R-4.4.8 an entry across midnight belongs to the date it starts on and lasts 4:00 h", () => {
    const start = berlin("2026-06-10T22:00");
    const end = berlin("2026-06-11T02:00");

    expect(localDateOf(start).toString()).toBe("2026-06-10");
    expect(minutesBetween(start, end)).toBe(240);
  });

  it("O-8 a night shift over the clock change belongs to its clock-in date and lasts 9:00 h", () => {
    const clockIn = berlin("2026-10-24T22:00");
    const clockOut = berlin("2026-10-25T06:00");

    expect(localDateOf(clockIn).toString()).toBe("2026-10-24");
    expect(minutesBetween(clockIn, clockOut)).toBe(540);
  });

  it("O-24 a night shift from Sunday 2026-11-01 counts in 2026-W44, while Monday 2026-11-02 is 2026-W45", () => {
    const workDayDate = localDateOf(berlin("2026-11-01T22:00"));

    expect(workDayDate.toString()).toBe("2026-11-01");
    expect(isoWeekOf(workDayDate)).toEqual({ isoYear: 2026, isoWeek: 44 });
    expect(isoWeekOf(date("2026-11-02"))).toEqual({ isoYear: 2026, isoWeek: 45 });
  });
});

describe("dayBounds", () => {
  it("R-4.10.6 the spring-forward day 2026-03-29 runs from 23:00Z to 22:00Z and has 23 hours", () => {
    const bounds = dayBounds(date("2026-03-29"));

    expect(spanText(bounds)).toBe("2026-03-28T23:00:00Z / 2026-03-29T22:00:00Z");
    expect(minutesBetween(bounds.start, bounds.end)).toBe(23 * 60);
  });

  it("R-4.10.6 the fall-back day 2026-10-25 runs from 22:00Z to 23:00Z and has 25 hours", () => {
    const bounds = dayBounds(date("2026-10-25"));

    expect(spanText(bounds)).toBe("2026-10-24T22:00:00Z / 2026-10-25T23:00:00Z");
    expect(minutesBetween(bounds.start, bounds.end)).toBe(25 * 60);
  });

  it("R-4.10.3 an ordinary summer day starts at Berlin midnight and has 24 hours", () => {
    const bounds = dayBounds(date("2026-07-01"));

    expect(spanText(bounds)).toBe("2026-06-30T22:00:00Z / 2026-07-01T22:00:00Z");
    expect(minutesBetween(bounds.start, bounds.end)).toBe(24 * 60);
  });

  it("R-4.10.3 a day ends exactly where the next day starts, also across the clock change", () => {
    expect(dayBounds(date("2026-03-28")).end.toString()).toBe(
      dayBounds(date("2026-03-29")).start.toString(),
    );
    expect(dayBounds(date("2026-03-29")).end.toString()).toBe(
      dayBounds(date("2026-03-30")).start.toString(),
    );
  });
});
