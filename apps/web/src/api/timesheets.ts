import {
  submittedWeeksResponseSchema,
  timesheetWeekSchema,
  type IsoWeek,
  type RejectWeekRequest,
  type ReopenWeekRequest,
  type SubmittedWeek,
  type TimesheetWeek,
} from "@time-tracking/shared";
import { requestData } from "./client";

function weekPath(userId: string, week: IsoWeek): string {
  return `/timesheets/${userId}/${String(week.isoYear)}/${String(week.isoWeek)}`;
}

export function fetchWeek(userId: string, week: IsoWeek): Promise<TimesheetWeek> {
  return requestData(weekPath(userId, week), timesheetWeekSchema);
}

export function submitWeek(userId: string, week: IsoWeek): Promise<TimesheetWeek> {
  return requestData(`${weekPath(userId, week)}/submit`, timesheetWeekSchema, { method: "POST" });
}

export function fetchSubmittedWeeks(): Promise<SubmittedWeek[]> {
  return requestData("/timesheets?status=submitted", submittedWeeksResponseSchema);
}

export function approveWeek(userId: string, week: IsoWeek): Promise<TimesheetWeek> {
  return requestData(`${weekPath(userId, week)}/approve`, timesheetWeekSchema, { method: "POST" });
}

export function rejectWeek(
  userId: string,
  week: IsoWeek,
  request: RejectWeekRequest,
): Promise<TimesheetWeek> {
  return requestData(`${weekPath(userId, week)}/reject`, timesheetWeekSchema, {
    method: "POST",
    body: request,
  });
}

export function reopenApprovedWeek(
  userId: string,
  week: IsoWeek,
  request: ReopenWeekRequest,
): Promise<TimesheetWeek> {
  return requestData(`${weekPath(userId, week)}/reopen`, timesheetWeekSchema, {
    method: "POST",
    body: request,
  });
}

export function reopenRejectedWeek(userId: string, week: IsoWeek): Promise<TimesheetWeek> {
  return requestData(`${weekPath(userId, week)}/reopen-rejected`, timesheetWeekSchema, {
    method: "POST",
  });
}
