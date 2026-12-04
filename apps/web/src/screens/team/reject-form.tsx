import { rejectWeekRequestSchema, type TimesheetWeek } from "@time-tracking/shared";
import { useState, type SubmitEvent, type ReactElement } from "react";
import { rejectWeek } from "../../api/timesheets";
import { ActionError } from "../../components/action-error/action-error";
import { buttonClassName } from "../../components/button/button";
import { ReasonField } from "../../components/reason-field/reason-field";
import { useAction } from "../../hooks/use-action";
import type { ApplyWeek } from "../my-week/apply-week";
import "./week-decision.scss";

type RejectFormProps = {
  timesheet: TimesheetWeek;
  applyWeek: ApplyWeek;
};

// R-4.5.14: a rejection needs a comment, checked with the same schema as the API.
export function RejectForm({ timesheet, applyWeek }: RejectFormProps): ReactElement {
  const [comment, setComment] = useState("");
  const rejectAction = useAction();
  const request = rejectWeekRequestSchema.safeParse({ comment });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!request.success) {
      return;
    }
    rejectAction.run(() => applyWeek(() => rejectWeek(timesheet.userId, timesheet, request.data)));
  }

  return (
    <form className="week-decision__form" onSubmit={handleSubmit}>
      <ReasonField
        label="Comment for the employee"
        hint="Required to reject. Say what to correct."
        value={comment}
        onChange={setComment}
      />
      <div>
        <button
          type="submit"
          className={buttonClassName("danger", true)}
          disabled={!request.success || rejectAction.isPending}
        >
          Reject
        </button>
      </div>
      <ActionError error={rejectAction.error} />
    </form>
  );
}
