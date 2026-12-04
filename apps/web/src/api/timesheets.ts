import { timesheetWeekSchema, type IsoWeek, type TimesheetWeek } from "@time-tracking/shared";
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

export function reopenRejectedWeek(userId: string, week: IsoWeek): Promise<TimesheetWeek> {
  return requestData(`${weekPath(userId, week)}/reopen-rejected`, timesheetWeekSchema, {
    method: "POST",
  });
}
