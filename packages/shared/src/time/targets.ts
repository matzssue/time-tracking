import { Temporal } from "temporal-polyfill";
import { weekDates, type IsoWeek } from "./weeks";

export type WorkModel = {
  validFrom: Temporal.PlainDate;
  weeklyMinutes: number;
  workingWeekdays: readonly number[];
};

function workModelValidOn(
  date: Temporal.PlainDate,
  workModels: readonly WorkModel[],
): WorkModel | undefined {
  let validModel: WorkModel | undefined;
  for (const workModel of workModels) {
    const isAlreadyValid = Temporal.PlainDate.compare(workModel.validFrom, date) <= 0;
    const isNewerThanChosen =
      validModel === undefined ||
      Temporal.PlainDate.compare(workModel.validFrom, validModel.validFrom) > 0;
    if (isAlreadyValid && isNewerThanChosen) {
      validModel = workModel;
    }
  }
  return validModel;
}

function distinctSortedWeekdays(weekdays: readonly number[]): number[] {
  return [...new Set(weekdays)].sort((first, second) => first - second);
}

export function dailyTargetMinutes(
  date: Temporal.PlainDate,
  workModels: readonly WorkModel[],
): number {
  const workModel = workModelValidOn(date, workModels);
  if (workModel === undefined) {
    return 0;
  }
  const workingWeekdays = distinctSortedWeekdays(workModel.workingWeekdays);
  const positionInWeek = workingWeekdays.indexOf(date.dayOfWeek);
  if (positionInWeek === -1) {
    return 0;
  }
  const baseMinutes = Math.floor(workModel.weeklyMinutes / workingWeekdays.length);
  const leftoverMinutes = workModel.weeklyMinutes % workingWeekdays.length;
  const hasExtraMinute = positionInWeek < leftoverMinutes;
  return hasExtraMinute ? baseMinutes + 1 : baseMinutes;
}

export function weeklyTargetMinutes(week: IsoWeek, workModels: readonly WorkModel[]): number {
  let targetMinutes = 0;
  for (const date of weekDates(week)) {
    targetMinutes += dailyTargetMinutes(date, workModels);
  }
  return targetMinutes;
}
