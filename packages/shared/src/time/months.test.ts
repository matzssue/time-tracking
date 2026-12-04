import { describe, expect, it } from "vitest";
import { monthBounds, previousMonthOf, Temporal } from "../index";

describe("monthBounds", () => {
  it("R-4.10.3 runs March 2026 from Berlin midnight in winter time to Berlin midnight in summer time", () => {
    const bounds = monthBounds(Temporal.PlainYearMonth.from("2026-03"));

    expect([bounds.start.toString(), bounds.end.toString()]).toEqual([
      "2026-02-28T23:00:00Z",
      "2026-03-31T22:00:00Z",
    ]);
  });
});

describe("previousMonthOf", () => {
  it("R-4.10.3 takes the month from the Berlin date, so 23:30 UTC on 31 December gives December", () => {
    expect(previousMonthOf(Temporal.Instant.from("2026-12-31T23:30:00Z")).toString()).toBe(
      "2026-12",
    );
  });
});
