import { Temporal } from "@time-tracking/shared";
import { describe, expect, it } from "vitest";
import { isoTimeRangeOf, workDayTimeInputs } from "./time-inputs";

describe("isoTimeRangeOf", () => {
  it("R-4.10.6 the message for a time the clock change skips names the field and the date", () => {
    const nightShift = { date: Temporal.PlainDate.from("2026-03-28"), time: "22:00" };

    expect(() =>
      isoTimeRangeOf(
        nightShift,
        { label: "Clock-in", localTime: "22:00", saved: null },
        { label: "Clock-out", localTime: "02:30", saved: null },
      ),
    ).toThrow("Clock-out 02:30 does not exist on Sun 29 Mar");
  });

  it("R-4.4.2 O-24 works the clock-out of a night shift out again when the clock-in moves from 22:00 to 05:00", () => {
    const { clockIn, clockOut } = workDayTimeInputs(
      {
        clockIn: { instant: "2026-12-08T21:00:00Z", localTime: "22:00" },
        clockOut: { instant: "2026-12-09T05:00:00Z", localTime: "06:00" },
      },
      true,
      "05:00",
      "06:00",
    );

    const range = isoTimeRangeOf(
      { date: Temporal.PlainDate.from("2026-12-08"), time: "05:00" },
      clockIn,
      clockOut,
    );

    expect(range).toEqual({ start: "2026-12-08T04:00:00Z", end: "2026-12-08T05:00:00Z" });
  });
});
