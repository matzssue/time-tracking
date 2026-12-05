import {
  ENTRY_CATEGORIES,
  Temporal,
  timeEntryChangeRequestSchema,
  workDayStartOf,
  type EntryCategory,
  type Project,
  type TimeEntry,
} from "@time-tracking/shared";
import { useId, useState, type ReactElement } from "react";
import { createTimeEntry, updateTimeEntry } from "../../api/manual-changes";
import { fetchProjects } from "../../api/projects";
import { Button } from "../../components/button/button";
import { FormField } from "../../components/form-field/form-field";
import { ReasonField } from "../../components/reason-field/reason-field";
import { categoryLabels, entryLabel } from "../../copy/entry-label";
import { useRemoteData } from "../../hooks/use-remote-data";
import { ChangeDialog } from "./change-dialog";
import { parseChangeRequest } from "./parse-change-request";
import type { WorkDayRecords } from "./record-rows";
import { reasonHint } from "./reason-hint";
import { TimeField } from "./time-field";
import {
  isoTimeRangeOf,
  nextDayHint,
  savedTimeOf,
  workDayStartNote,
  type TimeInput,
} from "./time-inputs";
import { WorkDayOverview } from "./work-day-overview";
import "./entry-form.scss";

type EntryFormProps = {
  workDayRecords: WorkDayRecords;
  entry: TimeEntry | null;
  weekProjects: readonly Project[];
  onSaved: () => void;
  onClose: () => void;
};

const noChoice = "";

type EntryTarget = { projectId: string } | { category: EntryCategory };

function entryTargetFor(choice: string): EntryTarget {
  const category = ENTRY_CATEGORIES.find((candidate) => candidate === choice);
  return category === undefined ? { projectId: choice } : { category };
}

// O-29: an entry keeps a project the user has left, so that project stays in the list.
function projectChoices(
  memberProjects: readonly Project[],
  entry: TimeEntry | null,
  weekProjects: readonly Project[],
): readonly Project[] {
  if (entry === null || entry.projectId === null) {
    return memberProjects;
  }
  const currentProjectId = entry.projectId;
  if (memberProjects.some((project) => project.id === currentProjectId)) {
    return memberProjects;
  }
  return [...memberProjects, { id: currentProjectId, name: entryLabel(entry, weekProjects) }];
}

// A running entry has no Edit, so an entry being edited always has an end.
export function EntryForm({
  workDayRecords,
  entry,
  weekProjects,
  onSaved,
  onClose,
}: EntryFormProps): ReactElement {
  const savedStart = savedTimeOf(entry?.startedAt ?? null);
  const savedEnd = savedTimeOf(entry?.endedAt ?? null);
  const [startTime, setStartTime] = useState(savedStart?.localTime ?? "");
  const [endTime, setEndTime] = useState(savedEnd?.localTime ?? "");
  const [choice, setChoice] = useState(entry?.projectId ?? entry?.category ?? noChoice);
  const [reason, setReason] = useState("");
  const memberProjects = useRemoteData(fetchProjects);
  const selectId = useId();
  const workDayStart = workDayStartOf(Temporal.Instant.from(workDayRecords.workDay.clockedInAt));
  const loadedProjects = memberProjects.state.status === "success" ? memberProjects.state.data : [];
  const start: TimeInput = { label: "Start", localTime: startTime, saved: savedStart };
  const end: TimeInput = { label: "End", localTime: endTime, saved: savedEnd };

  async function save(): Promise<void> {
    const times = isoTimeRangeOf(workDayStart, start, end);
    const request = parseChangeRequest(timeEntryChangeRequestSchema, {
      startedAt: times.start,
      endedAt: times.end,
      reason,
      ...entryTargetFor(choice),
    });
    await (entry === null ? createTimeEntry(request) : updateTimeEntry(entry.id, request));
  }

  return (
    <ChangeDialog
      title={entry === null ? "Add entry" : "Edit entry"}
      submitLabel={entry === null ? "Add entry" : "Save entry"}
      save={save}
      onSaved={onSaved}
      onClose={onClose}
    >
      <WorkDayOverview records={workDayRecords} projects={weekProjects} />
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
      <FormField label="Project or category" controlId={selectId}>
        <select
          id={selectId}
          className="form-field__control"
          required
          value={choice}
          onChange={(event) => {
            setChoice(event.target.value);
          }}
        >
          <option value={noChoice} disabled>
            {memberProjects.state.status === "loading" ? "Loading projects" : "Choose a project"}
          </option>
          {projectChoices(loadedProjects, entry, weekProjects).map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
          {ENTRY_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {categoryLabels[category]}
            </option>
          ))}
        </select>
      </FormField>
      {memberProjects.state.status === "error" && (
        <div className="entry-form__projects-error">
          <p className="entry-form__projects-error-text">
            Your projects could not be loaded. General and Meeting still work.
          </p>
          <Button onClick={memberProjects.retry}>Try again</Button>
        </div>
      )}
      <ReasonField label="Reason" value={reason} onChange={setReason} hint={reasonHint} />
    </ChangeDialog>
  );
}
