import type { IsoWeek, OvertimeAccount as OvertimeAccountData } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { differenceText, durationText, dateTimeText } from "../../copy/time-text";
import { weekDatesText, weekTitleText } from "../../copy/week-text";
import "./overtime-account.scss";

type OvertimeAccountProps = {
  account: OvertimeAccountData;
  weekHref: (week: IsoWeek) => string;
};

// R-4.6.1: the balance is the saved difference of every approved week plus the corrections.
export function OvertimeAccount({ account, weekHref }: OvertimeAccountProps): ReactElement {
  const hasHistory = account.weeks.length > 0 || account.corrections.length > 0;

  return (
    <div className="overtime-account">
      <p className="overtime-account__balance">
        <span className="overtime-account__balance-label">Balance</span>
        <span className="overtime-account__balance-value">
          {differenceText(account.balanceMinutes)}
        </span>
      </p>
      {!hasHistory && (
        <p className="overtime-account__empty">
          No approved weeks and no corrections yet. The balance starts with the first approved week.
        </p>
      )}
      {account.weeks.length > 0 && (
        <table className="overtime-account__table">
          <caption className="overtime-account__caption">Approved weeks</caption>
          <thead className="overtime-account__head">
            <tr>
              <th scope="col">Week</th>
              <th scope="col" className="overtime-account__number">
                Target
              </th>
              <th scope="col" className="overtime-account__number">
                Actual
              </th>
              <th scope="col" className="overtime-account__number">
                Difference
              </th>
            </tr>
          </thead>
          <tbody className="overtime-account__body">
            {account.weeks.map((week) => (
              <tr
                key={`${String(week.isoYear)}-${String(week.isoWeek)}`}
                className="overtime-account__row"
              >
                <th scope="row" className="overtime-account__week">
                  <a className="overtime-account__link" href={weekHref(week)}>
                    {weekTitleText(week)}
                  </a>
                  <span className="overtime-account__dates">{weekDatesText(week)}</span>
                </th>
                <td className="overtime-account__number overtime-account__detail">
                  <span className="overtime-account__detail-label">Target </span>
                  {durationText(week.targetMinutes)}
                </td>
                <td className="overtime-account__number overtime-account__detail">
                  <span className="overtime-account__detail-label">Actual </span>
                  {durationText(week.actualMinutes)}
                </td>
                <td className="overtime-account__number overtime-account__difference">
                  {differenceText(week.differenceMinutes)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {account.corrections.length > 0 && (
        <section className="overtime-account__corrections" aria-label="Corrections">
          <h3 className="overtime-account__caption">Corrections</h3>
          <ol className="overtime-account__correction-list">
            {account.corrections.map((correction) => (
              <li key={correction.id} className="overtime-account__correction">
                <p className="overtime-account__correction-line">
                  <span>
                    {dateTimeText(correction.bookedAt)}, by {correction.bookedBy.name}
                  </span>
                  <span className="overtime-account__difference">
                    {differenceText(correction.minutes)}
                  </span>
                </p>
                <p className="overtime-account__reason">{correction.reason}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
