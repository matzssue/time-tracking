import type { IsoWeek, UserRole } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { fetchTeam } from "../../api/team";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";
import { teamWeekHash } from "../../navigation/route";
import "./team-list.scss";

const roleLabels: Record<UserRole, string> = {
  employee: "Employee",
  manager: "Manager",
  admin: "Admin",
};

export function TeamPeople({ currentWeek }: { currentWeek: IsoWeek }): ReactElement {
  const teamData = useRemoteData(fetchTeam);

  return (
    <section className="team-list" aria-labelledby="team-people-title">
      <h2 className="team-list__title" id="team-people-title">
        People
      </h2>
      {teamData.state.status === "loading" && <Skeleton shapes={["line", "line", "line"]} />}
      {teamData.state.status === "error" && (
        <ErrorPanel
          title="The team could not be loaded."
          error={teamData.state.error}
          onRetry={teamData.retry}
        />
      )}
      {teamData.state.status === "success" && teamData.state.data.length === 0 && (
        <p className="team-list__empty">No one is on your team yet.</p>
      )}
      {teamData.state.status === "success" && teamData.state.data.length > 0 && (
        <ul className="team-list__items">
          {teamData.state.data.map((person) => (
            <li key={person.id}>
              <a className="team-list__row" href={teamWeekHash(person.id, currentWeek)}>
                <span className="team-list__name">{person.name}</span>
                <span className="team-list__detail">{roleLabels[person.role]}</span>
                <span className="team-list__detail">Current week</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
