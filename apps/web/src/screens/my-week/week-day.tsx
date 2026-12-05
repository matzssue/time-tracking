import { Temporal, type Project, type WeekDay as WeekDayData } from "@time-tracking/shared";
import { useId, type ReactElement, type ReactNode } from "react";
import { dayText, durationText } from "../../copy/time-text";
import { dayElementId } from "./day-element-id";
import { recordRowsOf, type RecordRow, type WorkDayRecords } from "./record-rows";
import { UnassignedStretches } from "./unassigned-stretches";
import "./week-day.scss";

type WeekDayProps = {
  day: WeekDayData;
  projects: readonly Project[];
  renderRowActions?: (row: RecordRow, records: WorkDayRecords) => ReactNode;
  dayActions?: ReactNode;
};

// Each work day is its own row group. Its row is the group's heading, so its breaks and entries
// read as part of it.
export function WeekDay({
  day,
  projects,
  renderRowActions,
  dayActions,
}: WeekDayProps): ReactElement {
  const headingId = useId();
  const hasRowActions = renderRowActions !== undefined;
  const unassignedStretches = day.workDays.flatMap((records) => records.unassignedStretches);

  function renderRow(row: RecordRow, records: WorkDayRecords): ReactElement {
    return (
      <tr key={row.key} className={`week-day__row week-day__row--${row.record.kind}`}>
        {row.record.kind === "work-day" ? (
          <th scope="rowgroup" className="week-day__label">
            {row.label}
          </th>
        ) : (
          <td className="week-day__label">{row.label}</td>
        )}
        <td className="week-day__time">{row.timeRange}</td>
        <td className="week-day__duration">
          {row.durationMinutes === null ? "running" : durationText(row.durationMinutes)}
        </td>
        {hasRowActions && <td className="week-day__actions">{renderRowActions(row, records)}</td>}
      </tr>
    );
  }

  return (
    <section
      className="week-day"
      id={dayElementId(day.date)}
      tabIndex={-1}
      aria-labelledby={headingId}
    >
      <header className="week-day__header">
        <h3 className="week-day__date" id={headingId}>
          {dayText(day.date)}
        </h3>
        <p className="week-day__summary">
          <span className="week-day__net">{durationText(day.netMinutes)}</span>
          <span className="week-day__target"> of {durationText(day.targetMinutes)}</span>
        </p>
      </header>
      {day.workDays.length === 0 ? (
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
          {day.workDays.map((records) => (
            <tbody key={records.workDay.id} className="week-day__body">
              {recordRowsOf(records, projects).map((row) => renderRow(row, records))}
            </tbody>
          ))}
        </table>
      )}
      <UnassignedStretches
        listedDate={Temporal.PlainDate.from(day.date)}
        stretches={unassignedStretches}
      />
      {dayActions}
    </section>
  );
}
