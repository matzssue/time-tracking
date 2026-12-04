import { useCallback, type ReactElement } from "react";
import { fetchOvertimeAccount } from "../../api/overtime";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { weekDatesText, weekTitleText } from "../../copy/week-text";
import { useRemoteData } from "../../hooks/use-remote-data";
import { teamWeekHash } from "../../navigation/route";
import "./admin-section.scss";

// The overtime account lists exactly the approved weeks, which are the ones that can be reopened.
export function ApprovedWeeks({ userId }: { userId: string }): ReactElement {
  const loadAccount = useCallback(() => fetchOvertimeAccount(userId), [userId]);
  const accountData = useRemoteData(loadAccount);

  if (accountData.state.status === "loading") {
    return <Skeleton shapes={["line", "line"]} />;
  }
  if (accountData.state.status === "error") {
    return (
      <ErrorPanel
        title="The approved weeks could not be loaded."
        error={accountData.state.error}
        onRetry={accountData.retry}
      />
    );
  }
  const { weeks } = accountData.state.data;
  if (weeks.length === 0) {
    return <p className="admin-section__hint">This person has no approved weeks yet.</p>;
  }

  return (
    <ul className="admin-section__list">
      {[...weeks].reverse().map((week) => (
        <li key={`${String(week.isoYear)}-${String(week.isoWeek)}`}>
          <a className="admin-section__row-link" href={teamWeekHash(userId, week)}>
            <span>{weekTitleText(week)}</span>
            <span className="admin-section__muted">{weekDatesText(week)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
