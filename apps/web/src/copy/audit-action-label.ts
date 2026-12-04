import { AUDIT_ACTIONS, type AuditAction } from "@time-tracking/shared";

const actionLabels: Record<AuditAction, string> = {
  "work_day.clocked_in": "Clocked in",
  "work_day.clocked_out": "Clocked out",
  "work_day.created": "Work day added",
  "work_day.updated": "Work day changed",
  "work_day.deleted": "Work day deleted",
  "work_day.discarded": "Work day dropped, shorter than a minute",
  "break.started": "Break started",
  "break.ended": "Break ended",
  "break.created": "Break added",
  "break.updated": "Break changed",
  "break.deleted": "Break deleted",
  "break.discarded": "Break dropped, shorter than a minute",
  "time_entry.started": "Timer started",
  "time_entry.stopped": "Timer stopped",
  "time_entry.created": "Entry added",
  "time_entry.updated": "Entry changed",
  "time_entry.deleted": "Entry deleted",
  "time_entry.discarded": "Timer dropped, shorter than a minute",
  "timesheet.submitted": "Week submitted",
  "timesheet.approved": "Week approved",
  "timesheet.rejected": "Week rejected",
  "timesheet.reopened": "Approved week reopened",
  "timesheet.reopened_by_owner": "Rejected week reopened",
  "overtime.corrected": "Overtime corrected",
};

export function auditActionLabel(action: string): string {
  const knownAction = AUDIT_ACTIONS.find((candidate) => candidate === action);
  return knownAction === undefined ? action : actionLabels[knownAction];
}
