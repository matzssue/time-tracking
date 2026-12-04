import { reopenWeekRequestSchema, type TimesheetWeek } from "@time-tracking/shared";
import { useState, type SubmitEvent, type ReactElement } from "react";
import { reopenApprovedWeek } from "../../api/timesheets";
import { ActionError } from "../../components/action-error/action-error";
import { buttonClassName } from "../../components/button/button";
import { ReasonField } from "../../components/reason-field/reason-field";
import { useAction } from "../../hooks/use-action";
import type { ApplyWeek } from "../my-week/apply-week";
import "./week-decision.scss";

type ReopenFormProps = {
  timesheet: TimesheetWeek;
  applyWeek: ApplyWeek;
};

// R-4.5.18, R-4.5.19: only an admin reopens an approved week, and only with a reason.
export function ReopenForm({ timesheet, applyWeek }: ReopenFormProps): ReactElement {
  const [reason, setReason] = useState("");
  const reopenAction = useAction();
  const request = reopenWeekRequestSchema.safeParse({ reason });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!request.success) {
      return;
    }
    reopenAction.run(() =>
      applyWeek(() => reopenApprovedWeek(timesheet.userId, timesheet, request.data)),
    );
  }

  return (
    <form className="week-decision__form" onSubmit={handleSubmit}>
      <ReasonField
        label="Reason for reopening"
        hint="Required. The week goes back to open, and the employee can correct it."
        value={reason}
        onChange={setReason}
      />
      <div>
        <button
          type="submit"
          className={buttonClassName("danger", true)}
          disabled={!request.success || reopenAction.isPending}
        >
          Reopen
        </button>
      </div>
      <ActionError error={reopenAction.error} />
    </form>
  );
}
