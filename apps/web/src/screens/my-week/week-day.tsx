import type { Project, WeekDay as WeekDayData } from "@time-tracking/shared";
import { useId, type ReactElement } from "react";
import { dayText, durationText } from "../../copy/time-text";
import { recordRowsOf } from "./record-rows";
import "./week-day.scss";

type WeekDayProps = {
  day: WeekDayData;
  projects: readonly Project[];
};

export function WeekDay({ day, projects }: WeekDayProps): ReactElement {
  const headingId = useId();
  const rows = day.workDays.flatMap((records) => recordRowsOf(records, projects));

  return (
    <section className="week-day" aria-labelledby={headingId}>
      <header className="week-day__header">
        <h3 className="week-day__date" id={headingId}>
          {dayText(day.date)}
        </h3>
        <p className="week-day__summary">
          <span className="week-day__net">{durationText(day.netMinutes)}</span>
          <span className="week-day__target"> of {durationText(day.targetMinutes)}</span>
        </p>
      </header>
      {rows.length === 0 ? (
        <p className="week-day__empty">No time recorded.</p>
      ) : (
        <table className="week-day__table">
          <colgroup>
            <col className="week-day__column--label" />
            <col className="week-day__column--time" />
            <col className="week-day__column--duration" />
          </colgroup>
          <thead className="week-day__table-head">
            <tr>
              <th scope="col">Record</th>
              <th scope="col">Time</th>
              <th scope="col" className="week-day__duration">
                Net
              </th>
            </tr>
          </thead>
          <tbody className="week-day__body">
            {rows.map((row) => (
              <tr key={row.key} className={`week-day__row week-day__row--${row.kind}`}>
                <td className="week-day__label">{row.label}</td>
                <td className="week-day__time">{row.timeRange}</td>
                <td className="week-day__duration">
                  {row.durationMinutes === null ? "running" : durationText(row.durationMinutes)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
