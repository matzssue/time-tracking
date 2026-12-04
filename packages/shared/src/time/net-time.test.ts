import { describe, expect, it } from "vitest";
import {
  COMPANY_TIME_ZONE,
  Temporal,
  dayBreakdown,
  netMinutes,
  type TimeSpan,
  type WorkDayTimes,
} from "../index";

function berlin(localDateTime: string): Temporal.Instant {
  return Temporal.PlainDateTime.from(localDateTime)
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
}

function span(startLocal: string, endLocal: string): TimeSpan {
  return { start: berlin(startLocal), end: berlin(endLocal) };
}

function onDay(day: string, startTime: string, endTime: string): TimeSpan {
  return span(`${day}T${startTime}`, `${day}T${endTime}`);
}

function spansText(spans: readonly TimeSpan[]): string[] {
  return spans.map((item) => `${item.start.toString()} / ${item.end.toString()}`);
}

const day = "2026-03-02";

describe("netMinutes", () => {
  it("R-4.3.7 subtracts a break from clock-in to clock-out (07:00 to 15:30, break 0:30 = 8:00 h)", () => {
    expect(netMinutes(onDay(day, "07:00", "15:30"), [onDay(day, "12:00", "12:30")])).toBe(480);
  });

  it("R-4.3.7 subtracts every break", () => {
    const breaks = [onDay(day, "09:00", "09:15"), onDay(day, "12:00", "12:30")];

    expect(netMinutes(onDay(day, "07:00", "15:30"), breaks)).toBe(465);
  });

  it("R-4.3.5 deducts nothing automatically from a long day without breaks", () => {
    expect(netMinutes(onDay(day, "06:00", "17:00"), [])).toBe(660);
  });

  it("O-19 an entry 08:00 to 16:00 with a break 12:00 to 12:30 inside is 7:30 h net", () => {
    expect(netMinutes(onDay(day, "08:00", "16:00"), [onDay(day, "12:00", "12:30")])).toBe(450);
  });

  it("O-19 subtracts only the part of a break that lies inside the span", () => {
    expect(netMinutes(onDay(day, "08:00", "12:15"), [onDay(day, "12:00", "12:30")])).toBe(240);
  });

  it("O-19 ignores a break that lies outside the span", () => {
    expect(netMinutes(onDay(day, "13:00", "16:00"), [onDay(day, "12:00", "12:30")])).toBe(180);
  });

  it("O-19 an entry that lies wholly inside a break has no net time", () => {
    expect(netMinutes(onDay(day, "12:05", "12:20"), [onDay(day, "12:00", "12:30")])).toBe(0);
  });

  it("R-4.3.7 counts a running break up to the 'now' the caller passes as its end", () => {
    const now = berlin(`${day}T12:10`);
    const runningBreak = { start: berlin(`${day}T12:00`), end: now };

    expect(netMinutes({ start: berlin(`${day}T07:00`), end: now }, [runningBreak])).toBe(300);
  });

  it("O-8 a night shift over the fall-back change, 22:00 to 06:00 local, is 9:00 h", () => {
    expect(netMinutes(span("2026-10-24T22:00", "2026-10-25T06:00"), [])).toBe(540);
  });

  it("O-8 a night shift over the spring-forward change, 22:00 to 06:00 local, is 7:00 h", () => {
    expect(netMinutes(span("2026-03-28T22:00", "2026-03-29T06:00"), [])).toBe(420);
  });

  it("O-8 subtracts a break that falls in the repeated hour of the fall-back night (the second 02:00 to 02:30)", () => {
    const secondHalfHour = {
      start: Temporal.Instant.from("2026-10-25T01:00Z"),
      end: Temporal.Instant.from("2026-10-25T01:30Z"),
    };

    expect(netMinutes(span("2026-10-24T22:00", "2026-10-25T06:00"), [secondHalfHour])).toBe(510);
  });
});

describe("dayBreakdown", () => {
  it("O-3 a day 07:00 to 15:30 with a 0:30 break and 7:00 h of entries has 1:00 h Unassigned", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:30"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [
        { key: "Bridge", span: onDay(day, "07:00", "11:30") },
        { key: "Depot", span: onDay(day, "11:30", "14:30") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(480);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 270, Depot: 150 });
    expect(breakdown.unassignedMinutes).toBe(60);
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "14:30", "15:30")]));
  });

  it("O-3 finds the Unassigned stretches before, between and after the entries, in order", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "17:00"),
      breaks: [],
      entries: [
        { key: "Bridge", span: onDay(day, "08:00", "10:00") },
        { key: "Depot", span: onDay(day, "11:00", "16:00") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(600);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 120, Depot: 300 });
    expect(breakdown.unassignedMinutes).toBe(180);
    expect(spansText(breakdown.unassignedSpans)).toEqual(
      spansText([
        onDay(day, "07:00", "08:00"),
        onDay(day, "10:00", "11:00"),
        onDay(day, "16:00", "17:00"),
      ]),
    );
  });

  it("O-3 finds the same Unassigned stretches when the entries are passed out of time order", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "17:00"),
      breaks: [],
      entries: [
        { key: "Depot", span: onDay(day, "11:00", "16:00") },
        { key: "Bridge", span: onDay(day, "08:00", "10:00") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(600);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 120, Depot: 300 });
    expect(breakdown.unassignedMinutes).toBe(180);
    expect(spansText(breakdown.unassignedSpans)).toEqual(
      spansText([
        onDay(day, "07:00", "08:00"),
        onDay(day, "10:00", "11:00"),
        onDay(day, "16:00", "17:00"),
      ]),
    );
  });

  it("O-3 keeps a break inside an Unassigned stretch instead of cutting the stretch at it", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:00"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [{ key: "Bridge", span: onDay(day, "07:00", "11:00") }],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(450);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 240 });
    expect(breakdown.unassignedMinutes).toBe(210);
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "11:00", "15:00")]));
  });

  it("O-3 a work day without entries is Unassigned as a whole", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:30"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(480);
    expect(breakdown.minutesByKey).toEqual({});
    expect(breakdown.unassignedMinutes).toBe(480);
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "07:00", "15:30")]));
  });

  it("O-3 a day fully covered by entries has no Unassigned time", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:30"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [
        { key: "Bridge", span: onDay(day, "07:00", "12:00") },
        { key: "Depot", span: onDay(day, "12:00", "15:30") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.minutesByKey).toEqual({ Bridge: 300, Depot: 180 });
    expect(breakdown.unassignedMinutes).toBe(0);
    expect(breakdown.unassignedSpans).toEqual([]);
  });

  it("O-3 leaves out a gap between entries that is exactly the lunch break", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:30"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [
        { key: "Bridge", span: onDay(day, "07:00", "12:00") },
        { key: "Depot", span: onDay(day, "12:30", "15:00") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(480);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 300, Depot: 150 });
    expect(breakdown.unassignedMinutes).toBe(30);
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "15:00", "15:30")]));
  });

  it("O-3 keeps a gap between entries that is only partly a break as one span with the break inside", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:30"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [
        { key: "Bridge", span: onDay(day, "07:00", "11:30") },
        { key: "Depot", span: onDay(day, "12:30", "15:30") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.minutesByKey).toEqual({ Bridge: 270, Depot: 180 });
    expect(breakdown.unassignedMinutes).toBe(30);
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "11:30", "12:30")]));
  });

  it("O-19 lists an entry that lies wholly inside a break under its key with 0 minutes", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:30"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [
        { key: "Bridge", span: onDay(day, "07:00", "12:00") },
        { key: "Call", span: onDay(day, "12:05", "12:20") },
        { key: "Depot", span: onDay(day, "12:30", "15:30") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.minutesByKey).toEqual({ Bridge: 300, Call: 0, Depot: 180 });
    expect(breakdown.unassignedMinutes).toBe(0);
  });

  it("R-4.5.3 adds up several entries on the same project", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "15:00"),
      breaks: [],
      entries: [
        { key: "Bridge", span: onDay(day, "07:00", "09:00") },
        { key: "Depot", span: onDay(day, "09:00", "10:00") },
        { key: "Bridge", span: onDay(day, "10:00", "15:00") },
      ],
    };

    expect(dayBreakdown([workDay]).minutesByKey).toEqual({ Bridge: 420, Depot: 60 });
  });

  it("R-4.2.10 time on General and Meeting counts as working time like a project", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "07:00", "11:00"),
      breaks: [],
      entries: [
        { key: "General", span: onDay(day, "07:00", "08:00") },
        { key: "Meeting", span: onDay(day, "08:00", "09:00") },
        { key: "Bridge", span: onDay(day, "09:00", "11:00") },
      ],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(240);
    expect(breakdown.minutesByKey).toEqual({ General: 60, Meeting: 60, Bridge: 120 });
    expect(breakdown.unassignedMinutes).toBe(0);
  });

  it("O-19 subtracts a break from the entry it overlaps", () => {
    const workDay: WorkDayTimes = {
      span: onDay(day, "08:00", "16:00"),
      breaks: [onDay(day, "12:00", "12:30")],
      entries: [{ key: "Bridge", span: onDay(day, "08:00", "16:00") }],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(450);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 450 });
    expect(breakdown.unassignedMinutes).toBe(0);
  });

  it("O-18 sums several work days on one date and does not count the gap between them", () => {
    const morning: WorkDayTimes = {
      span: onDay(day, "07:00", "12:00"),
      breaks: [],
      entries: [{ key: "Bridge", span: onDay(day, "07:00", "12:00") }],
    };
    const afternoon: WorkDayTimes = {
      span: onDay(day, "13:00", "17:00"),
      breaks: [onDay(day, "15:00", "15:15")],
      entries: [{ key: "Depot", span: onDay(day, "13:00", "16:00") }],
    };

    const breakdown = dayBreakdown([morning, afternoon]);

    expect(breakdown.netMinutes).toBe(525);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 300, Depot: 165 });
    expect(breakdown.unassignedMinutes).toBe(60);
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "16:00", "17:00")]));
  });

  it("O-18 lists the Unassigned stretches in time order when the work days are passed out of order", () => {
    const morning: WorkDayTimes = {
      span: onDay(day, "07:00", "12:00"),
      breaks: [],
      entries: [{ key: "Bridge", span: onDay(day, "08:00", "12:00") }],
    };
    const afternoon: WorkDayTimes = {
      span: onDay(day, "13:00", "17:00"),
      breaks: [],
      entries: [{ key: "Depot", span: onDay(day, "13:00", "16:00") }],
    };

    const breakdown = dayBreakdown([afternoon, morning]);

    expect(spansText(breakdown.unassignedSpans)).toEqual(
      spansText([onDay(day, "07:00", "08:00"), onDay(day, "16:00", "17:00")]),
    );
  });

  it("O-18 an empty list of work days has no time at all", () => {
    const breakdown = dayBreakdown([]);

    expect(breakdown.netMinutes).toBe(0);
    expect(breakdown.minutesByKey).toEqual({});
    expect(breakdown.unassignedMinutes).toBe(0);
    expect(breakdown.unassignedSpans).toEqual([]);
  });

  it("R-4.4.8 an entry across midnight counts in full on the work day it starts in (22:00 to 02:00 = 4:00 h)", () => {
    const workDay: WorkDayTimes = {
      span: span("2026-06-10T20:00", "2026-06-11T03:00"),
      breaks: [],
      entries: [{ key: "Tunnel", span: span("2026-06-10T22:00", "2026-06-11T02:00") }],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(420);
    expect(breakdown.minutesByKey).toEqual({ Tunnel: 240 });
    expect(breakdown.unassignedMinutes).toBe(180);
  });

  it("O-24 an entry 01:00 to 05:00 on Monday inside a night shift from Sunday 22:00 counts on the work day", () => {
    const workDay: WorkDayTimes = {
      span: span("2026-11-01T22:00", "2026-11-02T06:00"),
      breaks: [],
      entries: [{ key: "Tunnel", span: span("2026-11-02T01:00", "2026-11-02T05:00") }],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(480);
    expect(breakdown.minutesByKey).toEqual({ Tunnel: 240 });
    expect(breakdown.unassignedMinutes).toBe(240);
    expect(spansText(breakdown.unassignedSpans)).toEqual(
      spansText([
        span("2026-11-01T22:00", "2026-11-02T01:00"),
        span("2026-11-02T05:00", "2026-11-02T06:00"),
      ]),
    );
  });

  it("O-8 a night shift over the fall-back change with one entry over the whole shift is 9:00 h on that entry", () => {
    const workDay: WorkDayTimes = {
      span: span("2026-10-24T22:00", "2026-10-25T06:00"),
      breaks: [],
      entries: [{ key: "Tunnel", span: span("2026-10-24T22:00", "2026-10-25T06:00") }],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(540);
    expect(breakdown.minutesByKey).toEqual({ Tunnel: 540 });
    expect(breakdown.unassignedMinutes).toBe(0);
  });

  it("R-4.5.2 an open work day and a running timer count up to the 'now' the caller passes", () => {
    const now = berlin(`${day}T10:00`);
    const workDay: WorkDayTimes = {
      span: { start: berlin(`${day}T07:00`), end: now },
      breaks: [],
      entries: [{ key: "Bridge", span: { start: berlin(`${day}T08:00`), end: now } }],
    };

    const breakdown = dayBreakdown([workDay]);

    expect(breakdown.netMinutes).toBe(180);
    expect(breakdown.minutesByKey).toEqual({ Bridge: 120 });
    expect(spansText(breakdown.unassignedSpans)).toEqual(spansText([onDay(day, "07:00", "08:00")]));
  });
});
