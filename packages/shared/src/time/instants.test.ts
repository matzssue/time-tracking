import { describe, expect, it } from "vitest";
import { COMPANY_TIME_ZONE, Temporal, cutToMinute, minutesBetween } from "../index";

function berlin(localDateTime: string): Temporal.Instant {
  return Temporal.PlainDateTime.from(localDateTime)
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
}

function utc(instant: string): Temporal.Instant {
  return Temporal.Instant.from(instant);
}

describe("cutToMinute", () => {
  it("O-6 drops the seconds and milliseconds of an instant", () => {
    expect(cutToMinute(utc("2026-03-02T07:59:59.999Z")).toString()).toBe("2026-03-02T07:59:00Z");
  });
});

describe("minutesBetween", () => {
  it("R-4.10.5 counts real elapsed minutes over the spring-forward night (01:00 to 04:00 is 2:00 h)", () => {
    expect(minutesBetween(berlin("2026-03-29T01:00"), berlin("2026-03-29T04:00"))).toBe(120);
  });

  it("R-4.10.5 counts real elapsed minutes over the fall-back night (01:00 to 04:00 is 4:00 h)", () => {
    expect(minutesBetween(berlin("2026-10-25T01:00"), berlin("2026-10-25T04:00"))).toBe(240);
  });

  it("O-6 counts only whole elapsed minutes (08:00:00 to 09:05:30 is 65 minutes)", () => {
    expect(minutesBetween(utc("2026-03-02T08:00:00Z"), utc("2026-03-02T09:05:30Z"))).toBe(65);
  });
});
