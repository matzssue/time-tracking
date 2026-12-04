import { describe, expect, it } from "vitest";
import { Temporal, instantInWorkDay, workDayStartOf } from "../index";

function date(isoDate: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(isoDate);
}

describe("instantInWorkDay", () => {
  it("O-24 R-4.10.6 a night shift from 22:00 on 2026-10-24 ends at 06:00 on the next day, after the clocks go back", () => {
    const result = instantInWorkDay({ date: date("2026-10-24"), time: "22:00" }, "06:00");

    expect(result).toMatchObject({ status: "valid", isNextDay: true });
    expect(result.status === "valid" && result.instant.toString()).toBe("2026-10-25T05:00:00Z");
  });

  it("O-24 puts a time earlier than the clock-in of a night shift on the next day", () => {
    const nightShift = workDayStartOf(Temporal.Instant.from("2026-11-01T21:00:00Z"));

    const result = instantInWorkDay(nightShift, "01:00");

    expect(result).toMatchObject({ status: "valid", isNextDay: true });
    expect(result.date.toString()).toBe("2026-11-02");
    expect(result.status === "valid" && result.instant.toString()).toBe("2026-11-02T00:00:00Z");
  });

  it("R-4.4.5 keeps a time equal to the clock-in on the same day, so the server rejects the empty range", () => {
    const result = instantInWorkDay({ date: date("2026-12-07"), time: "08:00" }, "08:00");

    expect(result).toMatchObject({ status: "valid", isNextDay: false });
  });

  it("R-4.10.6 reports 02:30 on 2026-10-25 as repeated instead of picking one of the two", () => {
    const result = instantInWorkDay({ date: date("2026-10-25"), time: "01:00" }, "02:30");

    expect(result).toMatchObject({ status: "repeated", isNextDay: false });
  });

  it("R-4.10.6 reports 02:30 after a night shift into 2026-03-29 as skipped by the clock change", () => {
    const result = instantInWorkDay({ date: date("2026-03-28"), time: "22:00" }, "02:30");

    expect(result).toMatchObject({ status: "skipped", isNextDay: true });
    expect(result.date.toString()).toBe("2026-03-29");
  });
});
