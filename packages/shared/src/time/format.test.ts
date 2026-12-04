import { describe, expect, it } from "vitest";
import { formatDuration } from "../index";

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
