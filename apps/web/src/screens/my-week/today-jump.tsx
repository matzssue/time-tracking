import { isoWeekOf, localDateOf, type IsoWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { Button } from "../../components/button/button";
import { useCurrentMinute } from "../../hooks/use-current-minute";
import { dayElementId } from "./day-element-id";

type TodayJumpProps = {
  week: IsoWeek;
};

// The app routes by the hash, so an "#anchor" link would change the route. Focusing today's day
// instead scrolls to it and tells a screen reader where the user is now.
export function TodayJump({ week }: TodayJumpProps): ReactElement | null {
  const today = localDateOf(useCurrentMinute());
  const currentWeek = isoWeekOf(today);
  if (currentWeek.isoYear !== week.isoYear || currentWeek.isoWeek !== week.isoWeek) {
    return null;
  }

  function goToToday(): void {
    const todayElement = document.getElementById(dayElementId(today.toString()));
    todayElement?.scrollIntoView({ block: "start" });
    todayElement?.focus({ preventScroll: true });
  }

  return <Button onClick={goToToday}>Go to today</Button>;
}
