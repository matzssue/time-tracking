import type { UserRole } from "@time-tracking/shared";
import type { Route } from "./route";

export type NavigationItem = {
  screen: Route["screen"];
  label: string;
  href: string;
};

const myDay: NavigationItem = { screen: "my-day", label: "My day", href: "#/today" };
const myWeek: NavigationItem = { screen: "my-week", label: "My week", href: "#/week" };
const team: NavigationItem = { screen: "team", label: "Team", href: "#/team" };
const admin: NavigationItem = { screen: "admin", label: "Admin", href: "#/admin" };

// The first item of each list is the role's start page. An admin records no time.
const itemsByRole: Record<UserRole, NavigationItem[]> = {
  employee: [myDay, myWeek],
  manager: [myDay, myWeek, team],
  admin: [team, admin],
};

export function navigationItemsFor(role: UserRole): NavigationItem[] {
  return itemsByRole[role];
}

export function startPageHref(role: UserRole): string | null {
  return navigationItemsFor(role).at(0)?.href ?? null;
}

export function canOpenScreen(role: UserRole, screen: Route["screen"]): boolean {
  return navigationItemsFor(role).some((item) => item.screen === screen);
}
