import { describe, expect, it } from "vitest";
import { parseRoute } from "./route";

const currentWeek = { isoYear: 2026, isoWeek: 49 };
const annaId = "5f1c2c8e-8d0a-4c55-9f43-2f1a8c3b7d10";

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

  it("R-5.15 opens a team member's week from #/team/<userId>/<isoYear>/<isoWeek>", () => {
    expect(parseRoute(`#/team/${annaId}/2026/48`, currentWeek)).toEqual({
      screen: "team",
      memberWeek: { userId: annaId, week: { isoYear: 2026, isoWeek: 48 } },
    });
  });

  it("R-5.15 shows not found for a team week whose user id is not a UUID", () => {
    expect(parseRoute("#/team/anna/2026/48", currentWeek)).toEqual({ screen: "not-found" });
  });

  it("R-5.21 opens the audit log section of Admin", () => {
    expect(parseRoute("#/admin/audit-log", currentWeek)).toEqual({
      screen: "admin",
      section: "audit-log",
    });
  });
});
