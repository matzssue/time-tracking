import type { UserRole } from "@time-tracking/shared";
import type { Route } from "./route";

export type NavigationItem = {
  screen: Route["screen"];
  label: string;
  href: string;
};

const myDay: NavigationItem = { screen: "my-day", label: "My day", href: "#/today" };
const myWeek: NavigationItem = { screen: "my-week", label: "My week", href: "#/week" };

// Team (manager) and Admin join these lists when their screens are built.
const itemsByRole: Record<UserRole, NavigationItem[]> = {
  employee: [myDay, myWeek],
  manager: [myDay, myWeek],
  admin: [],
};

export function navigationItemsFor(role: UserRole): NavigationItem[] {
  return itemsByRole[role];
}

export function canOpenScreen(role: UserRole, screen: Route["screen"]): boolean {
  return navigationItemsFor(role).some((item) => item.screen === screen);
}
