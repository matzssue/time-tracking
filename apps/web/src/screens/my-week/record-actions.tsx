import { Temporal, localDateOf, type DeleteRequest, type Project } from "@time-tracking/shared";
import { useState, type ReactElement } from "react";
import { deleteBreak, deleteTimeEntry, deleteWorkDay } from "../../api/manual-changes";
import { Button } from "../../components/button/button";
import { BreakForm } from "./break-form";
import { DeleteForm } from "./delete-form";
import { EntryForm } from "./entry-form";
import type { RecordRow, RowRecord, WorkDayRecords } from "./record-rows";
import { WorkDayForm, type DateRange } from "./work-day-form";
import "./record-actions.scss";

type RecordActionsProps = {
  row: RecordRow;
  workDayRecords: WorkDayRecords;
  dateRange: DateRange;
  weekProjects: readonly Project[];
  onChanged: () => void;
};

type OpenForm = "edit" | "delete" | "add-break" | "add-entry";

const recordNames: Record<RowRecord["kind"], string> = {
  "work-day": "work day",
  break: "break",
  entry: "entry",
};

const runningNotes: Record<RowRecord["kind"], string> = {
  "work-day": "Clock out on My day to change it.",
  break: "End the break on My day to change it.",
  entry: "Stop the timer on My day to change it.",
};

function deleteRecordOf(record: RowRecord, request: DeleteRequest): Promise<void> {
  switch (record.kind) {
    case "work-day":
      return deleteWorkDay(record.workDay.id, request);
    case "break":
      return deleteBreak(record.breakRecord.id, request);
    case "entry":
      return deleteTimeEntry(record.entry.id, request);
  }
}

// The API refuses to delete a work day that still has breaks or entries (WORK_DAY_NOT_EMPTY).
function canDelete(record: RowRecord): boolean {
  return record.kind !== "work-day" || !record.hasBreaksOrEntries;
}

export function RecordActions({
  row,
  workDayRecords,
  dateRange,
  weekProjects,
  onChanged,
}: RecordActionsProps): ReactElement {
  const [openForm, setOpenForm] = useState<OpenForm | null>(null);
  const { record } = row;

  function closeForm(): void {
    setOpenForm(null);
  }

  function renderEditForm(): ReactElement {
    switch (record.kind) {
      case "work-day":
        return (
          <WorkDayForm
            workDay={record.workDay}
            date={localDateOf(Temporal.Instant.from(record.workDay.clockedInAt)).toString()}
            dateRange={dateRange}
            isDateLocked={record.hasBreaksOrEntries}
            onSaved={onChanged}
            onClose={closeForm}
          />
        );
      case "break":
        return (
          <BreakForm
            workDay={record.workDay}
            breakRecord={record.breakRecord}
            onSaved={onChanged}
            onClose={closeForm}
          />
        );
      case "entry":
        return (
          <EntryForm
            workDayRecords={workDayRecords}
            entry={record.entry}
            weekProjects={weekProjects}
            onSaved={onChanged}
            onClose={closeForm}
          />
        );
    }
  }

  function renderForm(form: OpenForm): ReactElement {
    switch (form) {
      case "edit":
        return renderEditForm();
      case "delete":
        return (
          <DeleteForm
            title={`Delete ${recordNames[record.kind]}`}
            recordText={`${row.label}, ${row.timeRange}`}
            deleteRecord={(request) => deleteRecordOf(record, request)}
            onDeleted={onChanged}
            onClose={closeForm}
          />
        );
      case "add-break":
        return (
          <BreakForm
            workDay={record.workDay}
            breakRecord={null}
            onSaved={onChanged}
            onClose={closeForm}
          />
        );
      case "add-entry":
        return (
          <EntryForm
            workDayRecords={workDayRecords}
            entry={null}
            weekProjects={weekProjects}
            onSaved={onChanged}
            onClose={closeForm}
          />
        );
    }
  }

  const canChange = !row.isRunning;
  const canAddToWorkDay = record.kind === "work-day";

  return (
    <div className="record-actions">
      {row.isRunning && <p className="record-actions__note">{runningNotes[record.kind]}</p>}
      {(canChange || canAddToWorkDay) && (
        <div className="record-actions__buttons">
          {canChange && (
            <Button
              onClick={() => {
                setOpenForm("edit");
              }}
            >
              Edit
            </Button>
          )}
          {canChange && canDelete(record) && (
            <Button
              variant="danger"
              onClick={() => {
                setOpenForm("delete");
              }}
            >
              Delete
            </Button>
          )}
          {canAddToWorkDay && (
            <>
              <Button
                onClick={() => {
                  setOpenForm("add-break");
                }}
              >
                Add break
              </Button>
              <Button
                onClick={() => {
                  setOpenForm("add-entry");
                }}
              >
                Add entry
              </Button>
            </>
          )}
        </div>
      )}
      {openForm !== null && renderForm(openForm)}
    </div>
  );
}
