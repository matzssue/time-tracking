import { describe, expect, it } from "vitest";
import { formatDuration } from "../index";

describe("formatDuration", () => {
  it.each([
    { minutes: 537, shown: "8:57" },
    { minutes: 480, shown: "8:00" },
    { minutes: 60, shown: "1:00" },
    { minutes: 5, shown: "0:05" },
    { minutes: 59, shown: "0:59" },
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
    { minutes: -600, shown: "-10:00" },
  ])("R-4.10.7 shows a negative $minutes minutes as $shown", ({ minutes, shown }) => {
    expect(formatDuration(minutes)).toBe(shown);
  });

  it("R-4.10.8 shows 9 and a half hours as 9:30, never as a decimal", () => {
    expect(formatDuration(570)).toBe("9:30");
  });

  it("R-4.10.8 throws a RangeError for minutes that are not a whole number", () => {
    expect(() => formatDuration(65.5)).toThrow(RangeError);
  });
});
