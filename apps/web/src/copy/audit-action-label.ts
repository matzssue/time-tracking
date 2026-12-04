import { MANUAL_CHANGE_ACTIONS } from "@time-tracking/shared";

type ManualChangeAction = (typeof MANUAL_CHANGE_ACTIONS)[number];

const actionLabels: Record<ManualChangeAction, string> = {
  "work_day.created": "Work day added",
  "work_day.updated": "Work day changed",
  "work_day.deleted": "Work day deleted",
  "break.created": "Break added",
  "break.updated": "Break changed",
  "break.deleted": "Break deleted",
  "time_entry.created": "Entry added",
  "time_entry.updated": "Entry changed",
  "time_entry.deleted": "Entry deleted",
};

export function auditActionLabel(action: string): string {
  const manualChangeAction = MANUAL_CHANGE_ACTIONS.find((candidate) => candidate === action);
  return manualChangeAction === undefined ? action : actionLabels[manualChangeAction];
}
