export const USER_ROLES = ["employee", "manager", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const TIMESHEET_STATUSES = ["open", "submitted", "approved", "rejected"] as const;
export type TimesheetStatus = (typeof TIMESHEET_STATUSES)[number];

export const ENTRY_CATEGORIES = ["general", "meeting"] as const;
export type EntryCategory = (typeof ENTRY_CATEGORIES)[number];

export const AUDIT_ACTIONS = [
  "work_day.clocked_in",
  "work_day.clocked_out",
  "work_day.created",
  "work_day.updated",
  "work_day.deleted",
  "work_day.discarded",
  "break.started",
  "break.ended",
  "break.created",
  "break.updated",
  "break.deleted",
  "break.discarded",
  "time_entry.started",
  "time_entry.stopped",
  "time_entry.created",
  "time_entry.updated",
  "time_entry.deleted",
  "time_entry.discarded",
  "timesheet.submitted",
  "timesheet.approved",
  "timesheet.rejected",
  "timesheet.reopened",
  "timesheet.reopened_by_owner",
  "overtime.corrected",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const MANUAL_CHANGE_ACTIONS = [
  "work_day.created",
  "work_day.updated",
  "work_day.deleted",
  "break.created",
  "break.updated",
  "break.deleted",
  "time_entry.created",
  "time_entry.updated",
  "time_entry.deleted",
] as const satisfies readonly AuditAction[];

export const TIME_DATA_ACTIONS = [
  "work_day.clocked_in",
  "work_day.clocked_out",
  "work_day.created",
  "work_day.updated",
  "work_day.deleted",
  "work_day.discarded",
  "break.started",
  "break.ended",
  "break.created",
  "break.updated",
  "break.deleted",
  "break.discarded",
  "time_entry.started",
  "time_entry.stopped",
  "time_entry.created",
  "time_entry.updated",
  "time_entry.deleted",
  "time_entry.discarded",
] as const satisfies readonly AuditAction[];

export const AUDIT_ACTIONS_REQUIRING_REASON = [
  ...MANUAL_CHANGE_ACTIONS,
  "timesheet.rejected",
  "timesheet.reopened",
  "overtime.corrected",
] as const satisfies readonly AuditAction[];
