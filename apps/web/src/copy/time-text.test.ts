import { Temporal } from "@time-tracking/shared";
import { describe, expect, it } from "vitest";
import { timeRangeText } from "./time-text";

describe("timeRangeText", () => {
  it("O-24 marks both times of an entry after midnight inside a night shift with (+1)", () => {
    const listedDate = Temporal.PlainDate.from("2026-11-01");

    const text = timeRangeText(listedDate, "2026-11-02T01:00+01:00", "2026-11-02T05:00+01:00");

    expect(text).toBe("01:00 (+1) – 05:00 (+1)");
  });
});
