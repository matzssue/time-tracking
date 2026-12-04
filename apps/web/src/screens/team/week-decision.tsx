import type { TimesheetWeek, User } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { approveWeek } from "../../api/timesheets";
import { ActionError } from "../../components/action-error/action-error";
import { Button } from "../../components/button/button";
import { dateTimeText } from "../../copy/time-text";
import { useAction } from "../../hooks/use-action";
import type { ApplyWeek } from "../my-week/apply-week";
import { RejectForm } from "./reject-form";
import { ReopenForm } from "./reopen-form";
import "./week-decision.scss";

type WeekDecisionProps = {
  timesheet: TimesheetWeek;
  viewer: User;
  applyWeek: ApplyWeek;
};

function statusText(timesheet: TimesheetWeek, isOwnWeek: boolean): string {
  if (timesheet.status === "submitted" && timesheet.submittedAt !== null) {
    const nextStep = isOwnWeek
      ? "Your own week is decided by an admin."
      : "Check the manual changes, then decide.";
    return `Submitted ${dateTimeText(timesheet.submittedAt)}. ${nextStep}`;
  }
  if (timesheet.status === "approved" && timesheet.decidedAt !== null) {
    return `Approved ${dateTimeText(timesheet.decidedAt)}.`;
  }
  if (timesheet.status === "rejected" && timesheet.decidedAt !== null) {
    return `Rejected ${dateTimeText(timesheet.decidedAt)}: ${timesheet.rejectionComment ?? ""}`;
  }
  return "Not submitted yet. The employee can still change this week.";
}

// Only actions the viewer's role can ever do are offered; the API still decides
// (R-4.5.12, R-4.5.13, R-4.5.18, and no decision on one's own week).
export function WeekDecision({ timesheet, viewer, applyWeek }: WeekDecisionProps): ReactElement {
  const approveAction = useAction();
  const isOwnWeek = timesheet.userId === viewer.id;
  const canDecide = timesheet.status === "submitted" && !isOwnWeek;
  const canReopen = timesheet.status === "approved" && viewer.role === "admin";

  function handleApprove(): void {
    approveAction.run(() => applyWeek(() => approveWeek(timesheet.userId, timesheet)));
  }

  return (
    <section className="week-decision" aria-labelledby="week-decision-title">
      <h2 className="week-decision__title" id="week-decision-title">
        Decision
      </h2>
      <p className="week-decision__status">{statusText(timesheet, isOwnWeek)}</p>
      {canDecide && (
        <>
          <div>
            <Button
              variant="primary"
              isFullWidth
              onClick={handleApprove}
              disabled={approveAction.isPending}
            >
              Approve
            </Button>
            <ActionError error={approveAction.error} />
          </div>
          <RejectForm timesheet={timesheet} applyWeek={applyWeek} />
        </>
      )}
      {canReopen && <ReopenForm timesheet={timesheet} applyWeek={applyWeek} />}
    </section>
  );
}
