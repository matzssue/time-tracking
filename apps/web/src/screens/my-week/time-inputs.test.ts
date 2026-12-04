import { Temporal } from "@time-tracking/shared";
import { describe, expect, it } from "vitest";
import { isoTimeRangeOf } from "./time-inputs";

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

  it("R-4.4.2 keeps the saved clock-out of a work day that ends the next day when only the clock-in changes", () => {
    const savedClockOut = { instant: "2026-12-08T06:30:00Z", localTime: "07:30" };

    const range = isoTimeRangeOf(
      { date: Temporal.PlainDate.from("2026-12-07"), time: "06:45" },
      { label: "Clock-in", localTime: "06:45", saved: null },
      { label: "Clock-out", localTime: "07:30", saved: savedClockOut },
    );

    expect(range).toEqual({ start: "2026-12-07T05:45:00Z", end: "2026-12-08T06:30:00Z" });
  });
});
