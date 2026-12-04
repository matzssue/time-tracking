import { describe, expect, it } from "vitest";
import { monthBounds, Temporal } from "../index";

describe("monthBounds", () => {
  it("R-4.10.3 runs March 2026 from Berlin midnight in winter time to Berlin midnight in summer time", () => {
    const bounds = monthBounds(Temporal.PlainYearMonth.from("2026-03"));

    expect([bounds.start.toString(), bounds.end.toString()]).toEqual([
      "2026-02-28T23:00:00Z",
      "2026-03-31T22:00:00Z",
    ]);
  });
});
