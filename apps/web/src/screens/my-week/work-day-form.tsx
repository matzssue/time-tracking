import {
  Temporal,
  workDayChangeRequestSchema,
  type WorkDay,
  type WorkDayStart,
} from "@time-tracking/shared";
import { useId, useState, type ReactElement } from "react";
import { createWorkDay, updateWorkDay } from "../../api/manual-changes";
import { FormField } from "../../components/form-field/form-field";
import { ReasonField } from "../../components/reason-field/reason-field";
import { ChangeDialog } from "./change-dialog";
import { parseChangeRequest } from "./parse-change-request";
import { reasonHint } from "./reason-hint";
import { TimeField } from "./time-field";
import { isoTimeRangeOf, nextDayHint, savedTimeOf, workDayTimeInputs } from "./time-inputs";

export type DateRange = { min: string; max: string };

// `date` is the work day's date when editing, and the day it is added to otherwise.
type WorkDayFormProps = {
  workDay: WorkDay | null;
  date: string;
  dateRange: DateRange;
  isDateLocked: boolean;
  onSaved: () => void;
  onClose: () => void;
};

function workDayStartOfInputs(date: string, clockInTime: string): WorkDayStart | null {
  if (date === "") {
    return null;
  }
  return { date: Temporal.PlainDate.from(date), time: clockInTime };
}

// A running work day has no Edit, so a work day being edited always has a clock-out.
export function WorkDayForm({
  workDay,
  date,
  dateRange,
  isDateLocked,
  onSaved,
  onClose,
}: WorkDayFormProps): ReactElement {
  const savedClockIn = savedTimeOf(workDay?.clockedInAt ?? null);
  const savedClockOut = savedTimeOf(workDay?.clockedOutAt ?? null);
  const [dateValue, setDateValue] = useState(date);
  const [clockInTime, setClockInTime] = useState(savedClockIn?.localTime ?? "");
  const [clockOutTime, setClockOutTime] = useState(savedClockOut?.localTime ?? "");
  const [reason, setReason] = useState("");
  const dateId = useId();
  const workDayStart = workDayStartOfInputs(dateValue, clockInTime);
  const { clockIn, clockOut } = workDayTimeInputs(
    { clockIn: savedClockIn, clockOut: savedClockOut },
    dateValue === date,
    clockInTime,
    clockOutTime,
  );

  async function save(): Promise<void> {
    const times = isoTimeRangeOf(
      { date: Temporal.PlainDate.from(dateValue), time: clockInTime },
      clockIn,
      clockOut,
    );
    const request = parseChangeRequest(workDayChangeRequestSchema, {
      clockedInAt: times.start,
      clockedOutAt: times.end,
      reason,
    });
    await (workDay === null ? createWorkDay(request) : updateWorkDay(workDay.id, request));
  }

  return (
    <ChangeDialog
      title={workDay === null ? "Add work day" : "Edit work day"}
      submitLabel={workDay === null ? "Add work day" : "Save work day"}
      save={save}
      onSaved={onSaved}
      onClose={onClose}
    >
      <FormField
        label="Date"
        controlId={dateId}
        hint={
          isDateLocked
            ? "This work day has breaks or entries, so its date cannot change."
            : "A work day stays in its week."
        }
      >
        <input
          id={dateId}
          className="form-field__control"
          type="date"
          required
          disabled={isDateLocked}
          min={dateRange.min}
          max={dateRange.max}
          value={dateValue}
          aria-describedby={`${dateId}-hint`}
          onChange={(event) => {
            setDateValue(event.target.value);
          }}
        />
      </FormField>
      <div className="change-dialog__times">
        <TimeField label="Clock-in" value={clockInTime} onChange={setClockInTime} />
        <TimeField
          label="Clock-out"
          value={clockOutTime}
          onChange={setClockOutTime}
          hint={nextDayHint(workDayStart, clockOut)}
        />
      </div>
      <ReasonField label="Reason" value={reason} onChange={setReason} hint={reasonHint} />
    </ChangeDialog>
  );
}
