import { isoWeekOf, localDateOf, type IsoWeek, type User } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { Shell } from "./components/shell/shell";
import { readCurrentMinute } from "./hooks/use-current-minute";
import { canOpenScreen, startPageHref } from "./navigation/navigation-items";
import { parseRoute, teamWeekHash, weekHash, type Route } from "./navigation/route";
import { useHash } from "./navigation/use-hash";
import { AdminScreen } from "./screens/admin/admin-screen";
import { MyDayScreen } from "./screens/my-day/my-day-screen";
import { MyWeekScreen } from "./screens/my-week/my-week-screen";
import { TeamScreen } from "./screens/team/team-screen";
import { TeamWeekScreen } from "./screens/team/team-week-screen";
import { UnavailableScreen } from "./screens/unavailable/unavailable-screen";

type SignedInAppProps = {
  user: User;
  onSignedOut: () => void;
};

function readCurrentWeek(): IsoWeek {
  return isoWeekOf(localDateOf(readCurrentMinute()));
}

type ScreenRoute = Exclude<Route, { screen: "home" }>;

// Home shows the role's start page, the first screen of its navigation.
function routeForRole(route: Route, user: User, currentWeek: IsoWeek): ScreenRoute {
  const startHref = startPageHref(user.role);
  const shownRoute =
    route.screen === "home" && startHref !== null ? parseRoute(startHref, currentWeek) : route;
  if (shownRoute.screen === "home") {
    return { screen: "not-found" };
  }
  return canOpenScreen(user.role, shownRoute.screen) ? shownRoute : { screen: "not-found" };
}

function renderScreen(route: ScreenRoute, user: User, currentWeek: IsoWeek): ReactElement {
  switch (route.screen) {
    case "my-day":
      return <MyDayScreen userId={user.id} />;
    case "my-week":
      return <MyWeekScreen key={weekHash(route.week)} userId={user.id} week={route.week} />;
    case "team":
      return route.memberWeek === null ? (
        <TeamScreen currentWeek={currentWeek} />
      ) : (
        <TeamWeekScreen
          key={teamWeekHash(route.memberWeek.userId, route.memberWeek.week)}
          memberWeek={route.memberWeek}
          viewer={user}
        />
      );
    case "admin":
      return <AdminScreen key={route.section} section={route.section} />;
    case "not-found":
      return <UnavailableScreen message="This page does not exist or is not open to your role." />;
  }
}

export function SignedInApp({ user, onSignedOut }: SignedInAppProps): ReactElement {
  const hash = useHash();
  const currentWeek = readCurrentWeek();
  const route = routeForRole(parseRoute(hash, currentWeek), user, currentWeek);

  return (
    <Shell user={user} activeScreen={route.screen} onSignedOut={onSignedOut}>
      {renderScreen(route, user, currentWeek)}
    </Shell>
  );
}
