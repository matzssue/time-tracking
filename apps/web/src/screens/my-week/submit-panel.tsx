import { hasWeekStarted, type TimesheetWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { submitWeek } from "../../api/timesheets";
import { ActionError } from "../../components/action-error/action-error";
import { Button } from "../../components/button/button";
import { dateTimeText } from "../../copy/time-text";
import { useAction } from "../../hooks/use-action";
import { useCurrentMinute } from "../../hooks/use-current-minute";
import type { ApplyWeek } from "./apply-week";
import "./submit-panel.scss";

type SubmitPanelProps = {
  timesheet: TimesheetWeek;
  applyWeek: ApplyWeek;
};

function decisionText(timesheet: TimesheetWeek): string {
  if (timesheet.status === "submitted" && timesheet.submittedAt !== null) {
    return `Submitted ${dateTimeText(timesheet.submittedAt)}. Waiting for approval.`;
  }
  if (timesheet.status === "approved" && timesheet.decidedAt !== null) {
    return `Approved ${dateTimeText(timesheet.decidedAt)}.`;
  }
  return "";
}

export function SubmitPanel({ timesheet, applyWeek }: SubmitPanelProps): ReactElement | null {
  const submitAction = useAction();
  const now = useCurrentMinute();

  function handleSubmit(): void {
    submitAction.run(() => applyWeek(() => submitWeek(timesheet.userId, timesheet)));
  }

  if (timesheet.status === "rejected") {
    return null;
  }
  if (timesheet.status !== "open") {
    return <p className="submit-panel__decision">{decisionText(timesheet)}</p>;
  }
  if (!hasWeekStarted(timesheet, now)) {
    return (
      <p className="submit-panel__decision">
        This week has not started yet. You can submit it from its Monday on.
      </p>
    );
  }
  return (
    <section className="submit-panel" aria-label="Submit week">
      <p className="submit-panel__hint">
        After you submit, the week is locked until your manager decides.
      </p>
      <Button
        variant="primary"
        isFullWidth
        onClick={handleSubmit}
        disabled={submitAction.isPending}
      >
        Submit week
      </Button>
      <ActionError error={submitAction.error} />
    </section>
  );
}
