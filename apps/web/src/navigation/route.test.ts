import { describe, expect, it } from "vitest";
import { parseRoute } from "./route";

const currentWeek = { isoYear: 2026, isoWeek: 49 };

describe("parseRoute", () => {
  it("R-4.10.4 opens 2026-W53, which exists because 2026 has 53 ISO weeks", () => {
    expect(parseRoute("#/week/2026/53", currentWeek)).toEqual({
      screen: "my-week",
      week: { isoYear: 2026, isoWeek: 53 },
    });
  });

  it("R-4.10.4 shows not found for 2027-W53, which does not exist", () => {
    expect(parseRoute("#/week/2027/53", currentWeek)).toEqual({ screen: "not-found" });
  });
});
