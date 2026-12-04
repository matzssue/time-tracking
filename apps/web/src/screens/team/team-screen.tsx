import type { IsoWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { TeamPeople } from "./team-people";
import { WaitingWeeks } from "./waiting-weeks";
import "./team-screen.scss";

export function TeamScreen({ currentWeek }: { currentWeek: IsoWeek }): ReactElement {
  return (
    <div className="team-screen">
      <h1 className="team-screen__title">Team</h1>
      <WaitingWeeks />
      <TeamPeople currentWeek={currentWeek} />
    </div>
  );
}
