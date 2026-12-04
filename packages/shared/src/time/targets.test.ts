import { describe, expect, it } from "vitest";
import { Temporal, dailyTargetMinutes, weeklyTargetMinutes, type WorkModel } from "../index";

function date(isoDate: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(isoDate);
}

function model(
  validFrom: string,
  weeklyMinutes: number,
  workingWeekdays: readonly number[],
): WorkModel {
  return { validFrom: date(validFrom), weeklyMinutes, workingWeekdays };
}

const mondayToFriday = [1, 2, 3, 4, 5];
const fullTime = model("2026-01-05", 2400, mondayToFriday);
const week10 = { isoYear: 2026, isoWeek: 10 };

function dailyTargets(dates: readonly string[], workModels: readonly WorkModel[]): number[] {
  return dates.map((day) => dailyTargetMinutes(date(day), workModels));
}

const week10Dates = [
  "2026-03-02",
  "2026-03-03",
  "2026-03-04",
  "2026-03-05",
  "2026-03-06",
  "2026-03-07",
  "2026-03-08",
];

describe("dailyTargetMinutes", () => {
  it("R-4.5.7 40 h Monday to Friday gives 8:00 h on weekdays and nothing on the weekend", () => {
    expect(dailyTargets(week10Dates, [fullTime])).toEqual([480, 480, 480, 480, 480, 0, 0]);
  });

  it("R-4.5.7 20 h Monday to Wednesday gives 6:40 h on Monday to Wednesday and nothing after", () => {
    const partTime = model("2026-01-05", 1200, [1, 2, 3]);

    expect(dailyTargets(week10Dates, [partTime])).toEqual([400, 400, 400, 0, 0, 0, 0]);
  });

  it("O-11 2400 minutes over 7 days gives one extra minute to each of the first six days", () => {
    const everyDay = model("2026-01-05", 2400, [1, 2, 3, 4, 5, 6, 7]);

    expect(dailyTargets(week10Dates, [everyDay])).toEqual([343, 343, 343, 343, 343, 343, 342]);
  });

  it("O-11 gives the extra minutes to the earliest weekdays even when the weekdays are listed out of order", () => {
    const threeDays = model("2026-01-05", 1001, [5, 3, 1]);

    expect(dailyTargets(week10Dates, [threeDays])).toEqual([334, 0, 334, 0, 333, 0, 0]);
  });

  it("O-11 counts a weekday listed twice only once", () => {
    const withDuplicate = model("2026-01-05", 1200, [1, 2, 3, 3]);

    expect(dailyTargets(week10Dates, [withDuplicate])).toEqual([400, 400, 400, 0, 0, 0, 0]);
  });

  it("R-4.5.8 a new work model applies from its valid-from day on, the day before keeps the old one", () => {
    const fromWednesday = model("2026-03-04", 1800, mondayToFriday);

    expect(dailyTargetMinutes(date("2026-03-03"), [fullTime, fromWednesday])).toBe(480);
    expect(dailyTargetMinutes(date("2026-03-04"), [fullTime, fromWednesday])).toBe(360);
  });

  it("R-4.5.8 uses the latest valid-from on or before the day, whatever the order of the list", () => {
    const fromWednesday = model("2026-03-04", 1800, mondayToFriday);

    expect(dailyTargetMinutes(date("2026-03-05"), [fromWednesday, fullTime])).toBe(360);
    expect(dailyTargetMinutes(date("2026-03-03"), [fromWednesday, fullTime])).toBe(480);
  });

  it("O-11 a day before the first work model has a target of 0", () => {
    expect(dailyTargetMinutes(date("2026-01-02"), [fullTime])).toBe(0);
  });

  it("O-11 a user without any work model has a target of 0", () => {
    expect(dailyTargetMinutes(date("2026-03-02"), [])).toBe(0);
  });

  it("R-4.10.5 the 23-hour spring-forward Sunday keeps its normal target", () => {
    const everyDay = model("2026-01-05", 2400, [1, 2, 3, 4, 5, 6, 7]);

    expect(dailyTargetMinutes(date("2026-03-29"), [everyDay])).toBe(342);
  });
});

describe("weeklyTargetMinutes", () => {
  it("R-4.5.6 40 h Monday to Friday gives a week target of 40:00 h", () => {
    expect(weeklyTargetMinutes(week10, [fullTime])).toBe(2400);
  });

  it("O-11 the daily targets of an uneven split add up to the weekly minutes", () => {
    const everyDay = model("2026-01-05", 2400, [1, 2, 3, 4, 5, 6, 7]);

    expect(weeklyTargetMinutes(week10, [everyDay])).toBe(2400);
  });

  it("O-11 counts a weekday listed twice only once in the week target", () => {
    const withDuplicate = model("2026-01-05", 1200, [1, 2, 3, 3]);

    expect(weeklyTargetMinutes(week10, [withDuplicate])).toBe(1200);
  });

  it("R-4.5.8 40 h Mon-Fri until Wednesday and 20 h Mon-Wed from Thursday gives a week target of 24:00 h", () => {
    const fromThursday = model("2026-03-05", 1200, [1, 2, 3]);

    expect(dailyTargets(week10Dates, [fullTime, fromThursday])).toEqual([
      480, 480, 480, 0, 0, 0, 0,
    ]);
    expect(weeklyTargetMinutes(week10, [fullTime, fromThursday])).toBe(1440);
  });

  it("O-11 days before the first work model add nothing to the week target", () => {
    const fromWednesday = model("2026-03-04", 2400, mondayToFriday);

    expect(weeklyTargetMinutes(week10, [fromWednesday])).toBe(1440);
  });

  it("O-11 a user without any work model has a week target of 0", () => {
    expect(weeklyTargetMinutes(week10, [])).toBe(0);
  });

  it("R-4.5.8 a work model that starts later does not change the target of an earlier week", () => {
    const fromNextWeek = model("2026-03-09", 1200, [1, 2, 3]);

    expect(weeklyTargetMinutes(week10, [fullTime, fromNextWeek])).toBe(2400);
  });

  it.each([
    { name: "spring-forward", isoWeek: 13 },
    { name: "fall-back", isoWeek: 43 },
  ])("R-4.10.5 the $name week 2026-W$isoWeek keeps a target of 40:00 h", ({ isoWeek }) => {
    expect(weeklyTargetMinutes({ isoYear: 2026, isoWeek }, [fullTime])).toBe(2400);
  });

  it("R-4.6.9 2026-W53 counts its days in both calendar years", () => {
    expect(weeklyTargetMinutes({ isoYear: 2026, isoWeek: 53 }, [fullTime])).toBe(2400);
  });

  it("R-4.6.9 2026-W53 uses the old model in December and a new model from 2027-01-01", () => {
    const fromNewYear = model("2027-01-01", 1200, [1, 2, 3]);

    expect(weeklyTargetMinutes({ isoYear: 2026, isoWeek: 53 }, [fullTime, fromNewYear])).toBe(1920);
  });
});
