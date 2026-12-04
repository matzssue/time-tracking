import type { TimesheetWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { entryLabel } from "../../copy/entry-label";
import { differenceText, durationText } from "../../copy/time-text";
import "./week-totals.scss";

export function WeekTotals({ timesheet }: { timesheet: TimesheetWeek }): ReactElement {
  return (
    <section className="week-totals" aria-labelledby="week-totals-title">
      <h2 className="week-totals__title" id="week-totals-title">
        Totals
      </h2>
      <table className="week-totals__table">
        <tbody>
          {timesheet.totalsByProject.map((total) => (
            <tr key={total.projectId ?? total.category} className="week-totals__row">
              <th scope="row" className="week-totals__label">
                {entryLabel(total, timesheet.projects)}
              </th>
              <td className="week-totals__value">{durationText(total.minutes)}</td>
            </tr>
          ))}
          <tr className="week-totals__row">
            <th scope="row" className="week-totals__label">
              Unassigned
            </th>
            <td className="week-totals__value">{durationText(timesheet.unassignedMinutes)}</td>
          </tr>
          <tr className="week-totals__row week-totals__row--summary">
            <th scope="row" className="week-totals__label">
              Target
            </th>
            <td className="week-totals__value">{durationText(timesheet.targetMinutes)}</td>
          </tr>
          <tr className="week-totals__row">
            <th scope="row" className="week-totals__label">
              Actual
            </th>
            <td className="week-totals__value">{durationText(timesheet.actualMinutes)}</td>
          </tr>
          <tr className="week-totals__row week-totals__row--difference">
            <th scope="row" className="week-totals__label">
              Difference
            </th>
            <td className="week-totals__value">{differenceText(timesheet.differenceMinutes)}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
