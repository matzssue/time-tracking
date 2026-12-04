import { describe, expect, it } from "vitest";
import {
  AUDIT_ACTIONS,
  AUDIT_ACTIONS_REQUIRING_REASON,
  ENTRY_CATEGORIES,
  TIMESHEET_STATUSES,
  USER_ROLES,
} from "./value-lists";

describe("fixed value lists", () => {
  it("R-3.1 to R-3.9 has the three roles", () => {
    expect(USER_ROLES).toEqual(["employee", "manager", "admin"]);
  });

  it("R-4.5.10 to R-4.5.15 has the four timesheet statuses", () => {
    expect(TIMESHEET_STATUSES).toEqual(["open", "submitted", "approved", "rejected"]);
  });

  it("R-4.2.8 R-4.2.9 has the two general categories", () => {
    expect(ENTRY_CATEGORIES).toEqual(["general", "meeting"]);
  });

  it("R-4.8.1 to R-4.8.7 has every audit action", () => {
    expect(AUDIT_ACTIONS).toEqual([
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
    ]);
  });

  it("R-4.4.9 R-4.5.19 R-4.6.5 requires a reason for manual changes, rejections, admin reopens and corrections", () => {
    expect(AUDIT_ACTIONS_REQUIRING_REASON).toEqual([
      "work_day.created",
      "work_day.updated",
      "work_day.deleted",
      "break.created",
      "break.updated",
      "break.deleted",
      "time_entry.created",
      "time_entry.updated",
      "time_entry.deleted",
      "timesheet.rejected",
      "timesheet.reopened",
      "overtime.corrected",
    ]);
  });
});
