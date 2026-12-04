import type { IsoWeek, TimesheetWeek, User } from "@time-tracking/shared";
import { useCallback, useEffect, useRef, type ReactElement } from "react";
import { fetchTeam } from "../../api/team";
import { fetchWeek } from "../../api/timesheets";
import { EntryHistory } from "../../components/entry-history/entry-history";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";
import { teamWeekHash, type TeamMemberWeek } from "../../navigation/route";
import type { ApplyWeek } from "../my-week/apply-week";
import { ManualChanges } from "../my-week/manual-changes";
import { WeekDay } from "../my-week/week-day";
import { WeekHeader } from "../my-week/week-header";
import { WeekTotals } from "../my-week/week-totals";
import { WeekDecision } from "./week-decision";
import "./team-week-screen.scss";

type TeamWeekScreenProps = {
  memberWeek: TeamMemberWeek;
  viewer: User;
};

type TeamWeek = { timesheet: TimesheetWeek; personName: string | undefined };

// The week itself carries no name, so the name comes from the people the viewer may see.
async function loadTeamWeek({ userId, week }: TeamMemberWeek): Promise<TeamWeek> {
  const [timesheet, team] = await Promise.all([fetchWeek(userId, week), fetchTeam()]);
  const person = team.find((candidate) => candidate.id === userId);
  return { timesheet, personName: person?.name };
}

function hasRecordedTime(timesheet: TimesheetWeek): boolean {
  return timesheet.days.some((day) => day.workDays.length > 0);
}

export function TeamWeekScreen({ memberWeek, viewer }: TeamWeekScreenProps): ReactElement {
  const { userId, week } = memberWeek;
  const { isoYear, isoWeek } = week;
  const loadWeek = useCallback(
    () => loadTeamWeek({ userId, week: { isoYear, isoWeek } }),
    [userId, isoYear, isoWeek],
  );
  const weekData = useRemoteData(loadWeek);
  const requestedWeek = useRef({ userId, isoYear, isoWeek });
  useEffect(() => {
    requestedWeek.current = { userId, isoYear, isoWeek };
  }, [userId, isoYear, isoWeek]);
  const headerLinks = {
    weekHref: (otherWeek: IsoWeek) => teamWeekHash(userId, otherWeek),
    backLink: { href: "#/team", label: "Back to Team" },
  };

  if (weekData.state.status === "loading") {
    return (
      <div className="team-week-screen">
        <WeekHeader week={week} status={null} {...headerLinks} />
        <Skeleton shapes={["block", "block", "block"]} />
      </div>
    );
  }
  if (weekData.state.status === "error") {
    return (
      <div className="team-week-screen">
        <WeekHeader week={week} status={null} {...headerLinks} />
        <ErrorPanel
          title="This week could not be loaded."
          error={weekData.state.error}
          onRetry={weekData.retry}
        />
      </div>
    );
  }

  const { timesheet, personName } = weekData.state.data;
  // The team list leaves out the viewer, so a manager's own week takes the name from the session.
  const ownerName = timesheet.userId === viewer.id ? viewer.name : personName;
  const showWeek = weekData.show;
  // The user may have moved to another week while the request ran. Its answer then stays unseen.
  const applyWeek: ApplyWeek = async (request) => {
    const answer = await request();
    const current = requestedWeek.current;
    if (
      answer.userId === current.userId &&
      answer.isoYear === current.isoYear &&
      answer.isoWeek === current.isoWeek
    ) {
      showWeek({ timesheet: answer, personName });
    }
  };

  const weekClassName = weekData.isUpdating
    ? "team-week-screen__week team-week-screen__week--updating"
    : "team-week-screen__week";

  // The week part is keyed on the shown week, so an open dialog or an action error does not carry
  // over to the next week. The history is the same for every week of the person and stays mounted.
  return (
    <div className="team-week-screen">
      <div
        key={teamWeekHash(timesheet.userId, timesheet)}
        className={weekClassName}
        aria-busy={weekData.isUpdating}
      >
        <WeekHeader
          week={timesheet}
          status={timesheet.status}
          personName={ownerName}
          {...headerLinks}
        />
        <ManualChanges changes={timesheet.manualChanges} projects={timesheet.projects} />
        <WeekTotals timesheet={timesheet} />
        <section className="team-week-screen__days" aria-labelledby="team-week-days-title">
          <h2 className="team-week-screen__days-title" id="team-week-days-title">
            Days
          </h2>
          {hasRecordedTime(timesheet) ? (
            timesheet.days.map((day) => (
              <WeekDay key={day.date} day={day} projects={timesheet.projects} />
            ))
          ) : (
            <p className="team-week-screen__empty">No time recorded this week.</p>
          )}
        </section>
        <WeekDecision timesheet={timesheet} viewer={viewer} applyWeek={applyWeek} />
      </div>
      <EntryHistory key={timesheet.userId} userId={timesheet.userId} />
    </div>
  );
}
