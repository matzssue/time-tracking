import { addIsoWeeks, formatDayLabel, weekDates, type IsoWeek } from "@time-tracking/shared";
import type { ReactElement, ReactNode } from "react";
import { buttonClassName } from "../../components/button/button";
import { weekHash } from "../../navigation/route";
import "./week-header.scss";

type WeekHeaderProps = {
  week: IsoWeek;
  status: ReactNode;
};

function dateRangeText(week: IsoWeek): string {
  const dates = weekDates(week);
  const monday = dates.at(0);
  const sunday = dates.at(-1);
  if (monday === undefined || sunday === undefined) {
    return "";
  }
  return `${formatDayLabel(monday)} – ${formatDayLabel(sunday)}`;
}

export function WeekHeader({ week, status }: WeekHeaderProps): ReactElement {
  return (
    <header className="week-header">
      <div className="week-header__heading">
        <h1 className="week-header__title">
          Week {String(week.isoWeek)}, {String(week.isoYear)}
        </h1>
        <p className="week-header__dates">{dateRangeText(week)}</p>
      </div>
      <div className="week-header__status" aria-live="polite">
        {status}
      </div>
      <nav className="week-header__navigation" aria-label="Weeks">
        <a className={buttonClassName("secondary")} href={weekHash(addIsoWeeks(week, -1))}>
          Previous week
        </a>
        <a className={buttonClassName("secondary")} href={weekHash(addIsoWeeks(week, 1))}>
          Next week
        </a>
      </nav>
    </header>
  );
}
