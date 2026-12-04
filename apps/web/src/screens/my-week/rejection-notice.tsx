import type { TimesheetWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { reopenRejectedWeek } from "../../api/timesheets";
import { ActionError } from "../../components/action-error/action-error";
import { Button } from "../../components/button/button";
import { useAction } from "../../hooks/use-action";
import type { ApplyWeek } from "./apply-week";
import "./rejection-notice.scss";

type RejectionNoticeProps = {
  timesheet: TimesheetWeek;
  applyWeek: ApplyWeek;
};

// O-28: after the owner reopens a rejected week, the comment stays until the next submit.
export function RejectionNotice({ timesheet, applyWeek }: RejectionNoticeProps): ReactElement {
  const reopenAction = useAction();
  const isRejected = timesheet.status === "rejected";

  function handleReopen(): void {
    reopenAction.run(() => applyWeek(() => reopenRejectedWeek(timesheet.userId, timesheet)));
  }

  return (
    <section className="rejection-notice" aria-labelledby="rejection-notice-title">
      <h2 className="rejection-notice__title" id="rejection-notice-title">
        {isRejected ? "Your manager rejected this week" : "Your manager's comment"}
      </h2>
      {timesheet.rejectionComment !== null && (
        <p className="rejection-notice__comment">{timesheet.rejectionComment}</p>
      )}
      {isRejected && (
        <>
          <p className="rejection-notice__hint">
            Reopen the week to correct it, then submit again.
          </p>
          <Button isFullWidth onClick={handleReopen} disabled={reopenAction.isPending}>
            Reopen week
          </Button>
          <ActionError error={reopenAction.error} />
        </>
      )}
    </section>
  );
}
