import { isExistingIsoWeek, weekParamsSchema, type IsoWeek } from "@time-tracking/shared";

export const ADMIN_SECTIONS = ["weeks", "overtime", "export", "audit-log"] as const;
export type AdminSection = (typeof ADMIN_SECTIONS)[number];

export type TeamMemberWeek = { userId: string; week: IsoWeek };

export type Route =
  | { screen: "home" }
  | { screen: "my-day" }
  | { screen: "my-week"; week: IsoWeek }
  | { screen: "team"; memberWeek: TeamMemberWeek | null }
  | { screen: "admin"; section: AdminSection }
  | { screen: "not-found" };

const notFound: Route = { screen: "not-found" };

const weekHashPattern = /^#\/week\/(\d{4})\/(\d{1,2})$/;
const teamWeekHashPattern = /^#\/team\/([^/]+)\/(\d{4})\/(\d{1,2})$/;
const adminSectionHashPattern = /^#\/admin\/([a-z-]+)$/;

function myWeekRoute(match: RegExpExecArray): Route {
  const week = { isoYear: Number(match[1]), isoWeek: Number(match[2]) };
  return isExistingIsoWeek(week) ? { screen: "my-week", week } : notFound;
}

function teamWeekRoute(match: RegExpExecArray): Route {
  const params = weekParamsSchema.safeParse({
    userId: match[1],
    isoYear: match[2],
    isoWeek: match[3],
  });
  if (!params.success || !isExistingIsoWeek(params.data)) {
    return notFound;
  }
  const { userId, isoYear, isoWeek } = params.data;
  return { screen: "team", memberWeek: { userId, week: { isoYear, isoWeek } } };
}

function adminRoute(match: RegExpExecArray): Route {
  const section = ADMIN_SECTIONS.find((candidate) => candidate === match[1]);
  return section === undefined ? notFound : { screen: "admin", section };
}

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
  if (hash === "#/team") {
    return { screen: "team", memberWeek: null };
  }
  if (hash === "#/admin") {
    return { screen: "admin", section: "weeks" };
  }
  const weekMatch = weekHashPattern.exec(hash);
  if (weekMatch !== null) {
    return myWeekRoute(weekMatch);
  }
  const teamWeekMatch = teamWeekHashPattern.exec(hash);
  if (teamWeekMatch !== null) {
    return teamWeekRoute(teamWeekMatch);
  }
  const adminMatch = adminSectionHashPattern.exec(hash);
  if (adminMatch !== null) {
    return adminRoute(adminMatch);
  }
  return notFound;
}

export function weekHash(week: IsoWeek): string {
  return `#/week/${String(week.isoYear)}/${String(week.isoWeek)}`;
}

export function teamWeekHash(userId: string, week: IsoWeek): string {
  return `#/team/${userId}/${String(week.isoYear)}/${String(week.isoWeek)}`;
}

export function adminSectionHash(section: AdminSection): string {
  return `#/admin/${section}`;
}
