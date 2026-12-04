import type { Project, WeekDay as WeekDayData } from "@time-tracking/shared";
import { useId, type ReactElement, type ReactNode } from "react";
import { dayText, durationText } from "../../copy/time-text";
import { recordRowsOf, type RecordRow } from "./record-rows";
import "./week-day.scss";

type WeekDayProps = {
  day: WeekDayData;
  projects: readonly Project[];
  renderRowActions?: (row: RecordRow) => ReactNode;
  dayActions?: ReactNode;
};

export function WeekDay({
  day,
  projects,
  renderRowActions,
  dayActions,
}: WeekDayProps): ReactElement {
  const headingId = useId();
  const rows = day.workDays.flatMap((records) => recordRowsOf(records, projects));
  const hasRowActions = renderRowActions !== undefined;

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
        <table
          className={
            hasRowActions ? "week-day__table week-day__table--editable" : "week-day__table"
          }
        >
          <colgroup className="week-day__columns">
            <col className="week-day__column--label" />
            <col className="week-day__column--time" />
            <col className="week-day__column--duration" />
            {hasRowActions && <col className="week-day__column--actions" />}
          </colgroup>
          <thead className="week-day__table-head">
            <tr>
              <th scope="col">Record</th>
              <th scope="col">Time</th>
              <th scope="col" className="week-day__duration">
                Net
              </th>
              {hasRowActions && (
                <th scope="col" className="week-day__changes-heading">
                  Changes
                </th>
              )}
            </tr>
          </thead>
          <tbody className="week-day__body">
            {rows.map((row) => (
              <tr key={row.key} className={`week-day__row week-day__row--${row.record.kind}`}>
                <td className="week-day__label">{row.label}</td>
                <td className="week-day__time">{row.timeRange}</td>
                <td className="week-day__duration">
                  {row.durationMinutes === null ? "running" : durationText(row.durationMinutes)}
                </td>
                {hasRowActions && <td className="week-day__actions">{renderRowActions(row)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {dayActions}
    </section>
  );
}
