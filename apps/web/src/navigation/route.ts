import { isExistingIsoWeek, type IsoWeek } from "@time-tracking/shared";

export type Route =
  | { screen: "home" }
  | { screen: "my-day" }
  | { screen: "my-week"; week: IsoWeek }
  | { screen: "not-found" };

const weekHashPattern = /^#\/week\/(\d{4})\/(\d{1,2})$/;

export function parseRoute(hash: string, currentWeek: IsoWeek): Route {
  if (hash === "" || hash === "#" || hash === "#/") {
    return { screen: "home" };
  }
  if (hash === "#/today") {
    return { screen: "my-day" };
  }
  if (hash === "#/week") {
    return { screen: "my-week", week: currentWeek };
  }
  const weekMatch = weekHashPattern.exec(hash);
  if (weekMatch === null) {
    return { screen: "not-found" };
  }
  const week = { isoYear: Number(weekMatch[1]), isoWeek: Number(weekMatch[2]) };
  if (!isExistingIsoWeek(week)) {
    return { screen: "not-found" };
  }
  return { screen: "my-week", week };
}

export function weekHash(week: IsoWeek): string {
  return `#/week/${String(week.isoYear)}/${String(week.isoWeek)}`;
}
