import { hasWeekStarted, type TimesheetWeek } from "@time-tracking/shared";
import { useState, type ReactElement } from "react";
import { submitWeek } from "../../api/timesheets";
import { Button } from "../../components/button/button";
import { dateTimeText } from "../../copy/time-text";
import { useCurrentMinute } from "../../hooks/use-current-minute";
import type { ApplyWeek } from "./apply-week";
import { ChangeDialog } from "./change-dialog";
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
  const [isConfirming, setIsConfirming] = useState(false);
  const now = useCurrentMinute();

  function closeConfirmation(): void {
    setIsConfirming(false);
  }

  function submit(): Promise<void> {
    return applyWeek(() => submitWeek(timesheet.userId, timesheet));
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
        onClick={() => {
          setIsConfirming(true);
        }}
      >
        Submit week
      </Button>
      {isConfirming && (
        <ChangeDialog
          title="Submit this week?"
          submitLabel="Submit week"
          save={submit}
          onSaved={closeConfirmation}
          onClose={closeConfirmation}
        >
          <p className="change-dialog__text">
            The week is locked until it is decided. It comes back to you if it is rejected, or if an
            admin reopens it after approval.
          </p>
        </ChangeDialog>
      )}
    </section>
  );
}
