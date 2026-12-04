import { describe, expect, it } from "vitest";
import { formatDayLabel, formatDuration, formatLocalTime, parseDuration, Temporal } from "../index";

describe("formatDuration", () => {
  it.each([
    { minutes: 537, shown: "8:57" },
    { minutes: 5, shown: "0:05" },
    { minutes: 7500, shown: "125:00" },
  ])("R-4.10.7 shows $minutes minutes as $shown", ({ minutes, shown }) => {
    expect(formatDuration(minutes)).toBe(shown);
  });

  it("R-4.10.7 shows zero as 0:00", () => {
    expect(formatDuration(0)).toBe("0:00");
  });

  it.each([
    { minutes: -90, shown: "-1:30" },
    { minutes: -5, shown: "-0:05" },
  ])("R-4.10.7 shows a negative $minutes minutes as $shown", ({ minutes, shown }) => {
    expect(formatDuration(minutes)).toBe(shown);
  });

  it("R-4.10.8 throws a RangeError for minutes that are not a whole number", () => {
    expect(() => formatDuration(65.5)).toThrow(RangeError);
  });
});

describe("parseDuration", () => {
  it("R-4.10.7 reads 8:57 as 537 minutes", () => {
    expect(parseDuration("8:57")).toBe(537);
  });

  it("R-4.6.4 reads -0:45 as minus 45 minutes", () => {
    expect(parseDuration("-0:45")).toBe(-45);
  });

  it("R-4.6.4 reads +1:30 as plus 90 minutes", () => {
    expect(parseDuration("+1:30")).toBe(90);
  });

  it.each(["1:60", "1.5"])("R-4.10.8 rejects %j, which is not H:MM", (text) => {
    expect(parseDuration(text)).toBeNull();
  });
});

describe("formatLocalTime", () => {
  it("R-4.10.3 R-4.10.5 shows Berlin wall-clock time on both sides of the October clock change", () => {
    expect(formatLocalTime(Temporal.Instant.from("2026-10-24T23:00:00Z"))).toBe("01:00");
    expect(formatLocalTime(Temporal.Instant.from("2026-10-25T04:00:00Z"))).toBe("05:00");
  });
});

describe("formatDayLabel", () => {
  it("shows 2026-11-30 as Mon 30 Nov", () => {
    expect(formatDayLabel(Temporal.PlainDate.from("2026-11-30"))).toBe("Mon 30 Nov");
  });
});
