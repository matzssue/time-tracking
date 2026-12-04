import { isoWeekOf, localDateOf, type IsoWeek, type User } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { Shell } from "./components/shell/shell";
import { readCurrentMinute } from "./hooks/use-current-minute";
import { canOpenScreen } from "./navigation/navigation-items";
import { parseRoute, weekHash, type Route } from "./navigation/route";
import { useHash } from "./navigation/use-hash";
import { MyDayScreen } from "./screens/my-day/my-day-screen";
import { MyWeekScreen } from "./screens/my-week/my-week-screen";
import { UnavailableScreen } from "./screens/unavailable/unavailable-screen";

type SignedInAppProps = {
  user: User;
  onSignedOut: () => void;
};

function readCurrentWeek(): IsoWeek {
  return isoWeekOf(localDateOf(readCurrentMinute()));
}

function routeForRole(route: Route, user: User): Route {
  if (route.screen === "home") {
    return canOpenScreen(user.role, "my-day") ? { screen: "my-day" } : route;
  }
  return canOpenScreen(user.role, route.screen) ? route : { screen: "not-found" };
}

function renderScreen(route: Route, user: User): ReactElement {
  switch (route.screen) {
    case "my-day":
      return <MyDayScreen userId={user.id} />;
    case "my-week":
      return <MyWeekScreen key={weekHash(route.week)} userId={user.id} week={route.week} />;
    case "home":
      return <UnavailableScreen message="There is nothing to show for your role yet." />;
    case "not-found":
      return <UnavailableScreen message="This page does not exist or is not open to your role." />;
  }
}

export function SignedInApp({ user, onSignedOut }: SignedInAppProps): ReactElement {
  const hash = useHash();
  const route = routeForRole(parseRoute(hash, readCurrentWeek()), user);

  return (
    <Shell user={user} activeScreen={route.screen} onSignedOut={onSignedOut}>
      {renderScreen(route, user)}
    </Shell>
  );
}
