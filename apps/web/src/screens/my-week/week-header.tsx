import {
  addIsoWeeks,
  isoWeekOf,
  localDateOf,
  type IsoWeek,
  type TimesheetStatus,
} from "@time-tracking/shared";
import type { ReactElement } from "react";
import { buttonClassName } from "../../components/button/button";
import { StatusBadge } from "../../components/status-badge/status-badge";
import { weekDatesText, weekTitleText } from "../../copy/week-text";
import { useCurrentMinute } from "../../hooks/use-current-minute";
import { weekHash } from "../../navigation/route";
import "./week-header.scss";

type WeekHeaderProps = {
  week: IsoWeek;
  status: TimesheetStatus | null;
  weekHref?: (week: IsoWeek) => string;
  personName?: string;
  backLink?: { href: string; label: string };
};

// Without the optional props this is the header of My week. Team passes the person's name,
// links to that person's weeks and a link back to the list.
export function WeekHeader({
  week,
  status,
  weekHref = weekHash,
  personName,
  backLink,
}: WeekHeaderProps): ReactElement {
  const currentWeek = isoWeekOf(localDateOf(useCurrentMinute()));
  const isCurrentWeek =
    currentWeek.isoYear === week.isoYear && currentWeek.isoWeek === week.isoWeek;

  return (
    <header className="week-header">
      {backLink !== undefined && (
        <a className="week-header__back" href={backLink.href}>
          {backLink.label}
        </a>
      )}
      <div className="week-header__heading">
        <h1 className="week-header__title">{personName ?? weekTitleText(week)}</h1>
        <p className="week-header__dates">
          {personName === undefined
            ? weekDatesText(week)
            : `${weekTitleText(week)}, ${weekDatesText(week)}`}
        </p>
      </div>
      <div className="week-header__status" aria-live="polite">
        {status === null ? (
          <span className="week-header__status-placeholder" aria-hidden="true">
            <StatusBadge status="open" />
          </span>
        ) : (
          <StatusBadge status={status} />
        )}
      </div>
      <nav className="week-header__navigation" aria-label="Weeks">
        <a className={buttonClassName("secondary")} href={weekHref(addIsoWeeks(week, -1))}>
          Previous week
        </a>
        <a className={buttonClassName("secondary")} href={weekHref(addIsoWeeks(week, 1))}>
          Next week
        </a>
        {!isCurrentWeek && (
          <a
            className={`${buttonClassName("secondary")} week-header__this-week`}
            href={weekHref(currentWeek)}
          >
            This week
          </a>
        )}
      </nav>
    </header>
  );
}
