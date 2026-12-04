import {
  Temporal,
  breakChangeRequestSchema,
  workDayStartOf,
  type Break,
  type WorkDay,
} from "@time-tracking/shared";
import { useState, type ReactElement } from "react";
import { createBreak, updateBreak } from "../../api/manual-changes";
import { ReasonField } from "../../components/reason-field/reason-field";
import { ChangeDialog } from "./change-dialog";
import { parseChangeRequest } from "./parse-change-request";
import { reasonHint } from "./reason-hint";
import { TimeField } from "./time-field";
import {
  isoTimeRangeOf,
  nextDayHint,
  savedTimeOf,
  workDayStartNote,
  type TimeInput,
} from "./time-inputs";

type BreakFormProps = {
  workDay: WorkDay;
  breakRecord: Break | null;
  onSaved: () => void;
  onClose: () => void;
};

// A running break has no Edit, so a break being edited always has an end.
export function BreakForm({
  workDay,
  breakRecord,
  onSaved,
  onClose,
}: BreakFormProps): ReactElement {
  const savedStart = savedTimeOf(breakRecord?.startedAt ?? null);
  const savedEnd = savedTimeOf(breakRecord?.endedAt ?? null);
  const [startTime, setStartTime] = useState(savedStart?.localTime ?? "");
  const [endTime, setEndTime] = useState(savedEnd?.localTime ?? "");
  const [reason, setReason] = useState("");
  const workDayStart = workDayStartOf(Temporal.Instant.from(workDay.clockedInAt));
  const start: TimeInput = { label: "Start", localTime: startTime, saved: savedStart };
  const end: TimeInput = { label: "End", localTime: endTime, saved: savedEnd };

  async function save(): Promise<void> {
    const times = isoTimeRangeOf(workDayStart, start, end);
    const request = parseChangeRequest(breakChangeRequestSchema, {
      startedAt: times.start,
      endedAt: times.end,
      reason,
    });
    await (breakRecord === null ? createBreak(request) : updateBreak(breakRecord.id, request));
  }

  return (
    <ChangeDialog
      title={breakRecord === null ? "Add break" : "Edit break"}
      submitLabel={breakRecord === null ? "Add break" : "Save break"}
      save={save}
      onSaved={onSaved}
      onClose={onClose}
    >
      <p className="change-dialog__note">{workDayStartNote(workDayStart)}</p>
      <div className="change-dialog__times">
        <TimeField
          label="Start"
          value={startTime}
          onChange={setStartTime}
          hint={nextDayHint(workDayStart, start)}
        />
        <TimeField
          label="End"
          value={endTime}
          onChange={setEndTime}
          hint={nextDayHint(workDayStart, end)}
        />
      </div>
      <ReasonField label="Reason" value={reason} onChange={setReason} hint={reasonHint} />
    </ChangeDialog>
  );
}
