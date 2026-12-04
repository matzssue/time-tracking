import {
  Temporal,
  isoWeekOf,
  localDateOf,
  type ProjectsResponse,
  type TimesheetWeek,
  type Today,
} from "@time-tracking/shared";
import { useCallback, useEffect, useRef, type ReactElement } from "react";
import { fetchWeek } from "../../api/timesheets";
import { useCurrentMinute } from "../../hooks/use-current-minute";
import { useRemoteData, type RemoteDataControls } from "../../hooks/use-remote-data";
import type { ApplyToday } from "./apply-today";
import { BreakPanel } from "./break-panel";
import { DayRecords } from "./day-records";
import { breaksSoFar, liveNetMinutes } from "./live-net-time";
import { TimerPanel } from "./timer-panel";
import { WorkDayPanel } from "./work-day-panel";

type MyDayContentProps = {
  userId: string;
  today: Today;
  projects: RemoteDataControls<ProjectsResponse>;
  onTodayChange: (today: Today) => void;
};

// O-24: everything in an open work day belongs to the date of its clock-in.
function recordsDateOf(today: Today, now: Temporal.Instant): Temporal.PlainDate {
  if (today.workDay === null) {
    return localDateOf(now);
  }
  return localDateOf(Temporal.Instant.from(today.workDay.clockedInAt));
}

function netMinutesNow(
  today: Today,
  timesheet: TimesheetWeek | null,
  now: Temporal.Instant,
): number {
  if (today.workDay === null || timesheet === null) {
    return today.netMinutes;
  }
  return liveNetMinutes(today.workDay, breaksSoFar(today, timesheet), now);
}

export function MyDayContent({
  userId,
  today,
  projects,
  onTodayChange,
}: MyDayContentProps): ReactElement {
  const now = useCurrentMinute();
  const recordsDate = recordsDateOf(today, now);
  const { isoYear, isoWeek } = isoWeekOf(recordsDate);
  const loadWeek = useCallback(
    () => fetchWeek(userId, { isoYear, isoWeek }),
    [userId, isoYear, isoWeek],
  );
  const week = useRemoteData(loadWeek);
  const timesheet = week.state.status === "success" ? week.state.data : null;
  const isClockedIn = today.workDay !== null;
  const currentMinute = now.epochMilliseconds;
  const refreshWeek = week.refresh;
  const lastSeenMinute = useRef(currentMinute);

  // The day total under Records comes from the server, so it is reloaded once a minute while working.
  // The first load already has the current minute, so only a later minute triggers a reload.
  useEffect(() => {
    if (lastSeenMinute.current === currentMinute) {
      return;
    }
    lastSeenMinute.current = currentMinute;
    if (isClockedIn) {
      refreshWeek();
    }
  }, [currentMinute, isClockedIn, refreshWeek]);

  const applyToday: ApplyToday = async (request) => {
    onTodayChange(await request());
    week.refresh();
  };

  return (
    <>
      <WorkDayPanel
        today={today}
        netMinutes={netMinutesNow(today, timesheet, now)}
        now={now}
        applyToday={applyToday}
      />
      {isClockedIn && (
        <TimerPanel today={today} now={now} projects={projects} applyToday={applyToday} />
      )}
      {isClockedIn && <BreakPanel today={today} applyToday={applyToday} />}
      <DayRecords date={recordsDate} week={week} />
    </>
  );
}
