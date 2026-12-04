import { describe, expect, it } from "vitest";
import { overtimeBalanceMinutes } from "../index";

describe("overtimeBalanceMinutes", () => {
  it("R-4.6.1 sums actual minus target over the approved weeks", () => {
    const approvedWeeks = [
      { targetMinutes: 2400, actualMinutes: 2520 },
      { targetMinutes: 2400, actualMinutes: 2340 },
    ];

    expect(overtimeBalanceMinutes(approvedWeeks, [])).toBe(60);
  });

  it("R-4.6.1 adds the manual corrections to the weeks", () => {
    const approvedWeeks = [{ targetMinutes: 2400, actualMinutes: 2520 }];

    expect(overtimeBalanceMinutes(approvedWeeks, [{ minutes: 90 }, { minutes: 30 }])).toBe(240);
  });

  it("R-4.6.4 subtracts a negative correction", () => {
    const approvedWeeks = [{ targetMinutes: 2400, actualMinutes: 2520 }];

    expect(overtimeBalanceMinutes(approvedWeeks, [{ minutes: -45 }, { minutes: 15 }])).toBe(90);
  });

  it("R-4.6.4 goes below zero when the minus hours outweigh the plus hours", () => {
    const approvedWeeks = [{ targetMinutes: 2400, actualMinutes: 2300 }];

    expect(overtimeBalanceMinutes(approvedWeeks, [{ minutes: -60 }])).toBe(-160);
  });

  it("R-4.6.1 counts corrections even without any approved week", () => {
    expect(overtimeBalanceMinutes([], [{ minutes: -30 }])).toBe(-30);
  });

  it("R-4.6.1 is 0 without approved weeks and corrections", () => {
    expect(overtimeBalanceMinutes([], [])).toBe(0);
  });

  it("R-4.6.8 keeps summing across the year end without a reset (2026-W52, 2026-W53, 2027-W01)", () => {
    const approvedWeeks = [
      { targetMinutes: 2400, actualMinutes: 2460 },
      { targetMinutes: 1920, actualMinutes: 1980 },
      { targetMinutes: 2400, actualMinutes: 2430 },
    ];

    expect(overtimeBalanceMinutes(approvedWeeks, [])).toBe(150);
  });
});
