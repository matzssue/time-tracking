import type { ReactElement } from "react";
import { fetchSubmittedWeeks } from "../../api/timesheets";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { dateTimeText } from "../../copy/time-text";
import { weekDatesText, weekTitleText } from "../../copy/week-text";
import { useRemoteData } from "../../hooks/use-remote-data";
import { teamWeekHash } from "../../navigation/route";
import "./team-list.scss";

// R-5.14: submitted weeks of the manager's team, or of everyone for an admin (O-22).
export function WaitingWeeks(): ReactElement {
  const weeksData = useRemoteData(fetchSubmittedWeeks);

  return (
    <section className="team-list" aria-labelledby="waiting-weeks-title">
      <h2 className="team-list__title" id="waiting-weeks-title">
        Waiting for approval
      </h2>
      {weeksData.state.status === "loading" && <Skeleton shapes={["line", "line"]} />}
      {weeksData.state.status === "error" && (
        <ErrorPanel
          title="The submitted weeks could not be loaded."
          error={weeksData.state.error}
          onRetry={weeksData.retry}
        />
      )}
      {weeksData.state.status === "success" && weeksData.state.data.length === 0 && (
        <p className="team-list__empty">No weeks are waiting for approval.</p>
      )}
      {weeksData.state.status === "success" && weeksData.state.data.length > 0 && (
        <ul className="team-list__items">
          {weeksData.state.data.map((submitted) => (
            <li
              key={`${submitted.userId}-${String(submitted.isoYear)}-${String(submitted.isoWeek)}`}
            >
              <a className="team-list__row" href={teamWeekHash(submitted.userId, submitted)}>
                <span className="team-list__name">{submitted.userName}</span>
                <span className="team-list__detail">
                  {weekTitleText(submitted)}, {weekDatesText(submitted)}
                </span>
                <span className="team-list__detail">
                  Submitted {dateTimeText(submitted.submittedAt)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
