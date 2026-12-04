import {
  breakSchema,
  timeEntrySchema,
  workDaySchema,
  type Break,
  type BreakChangeRequest,
  type DeleteRequest,
  type TimeEntry,
  type TimeEntryChangeRequest,
  type WorkDay,
  type WorkDayChangeRequest,
} from "@time-tracking/shared";
import { requestData, requestNoContent } from "./client";

export function createWorkDay(request: WorkDayChangeRequest): Promise<WorkDay> {
  return requestData("/work-days", workDaySchema, { method: "POST", body: request });
}

export function updateWorkDay(id: string, request: WorkDayChangeRequest): Promise<WorkDay> {
  return requestData(`/work-days/${id}`, workDaySchema, { method: "PATCH", body: request });
}

export function deleteWorkDay(id: string, request: DeleteRequest): Promise<void> {
  return requestNoContent(`/work-days/${id}`, { method: "DELETE", body: request });
}

export function createBreak(request: BreakChangeRequest): Promise<Break> {
  return requestData("/breaks", breakSchema, { method: "POST", body: request });
}

export function updateBreak(id: string, request: BreakChangeRequest): Promise<Break> {
  return requestData(`/breaks/${id}`, breakSchema, { method: "PATCH", body: request });
}

export function deleteBreak(id: string, request: DeleteRequest): Promise<void> {
  return requestNoContent(`/breaks/${id}`, { method: "DELETE", body: request });
}

export function createTimeEntry(request: TimeEntryChangeRequest): Promise<TimeEntry> {
  return requestData("/time-entries", timeEntrySchema, { method: "POST", body: request });
}

export function updateTimeEntry(id: string, request: TimeEntryChangeRequest): Promise<TimeEntry> {
  return requestData(`/time-entries/${id}`, timeEntrySchema, { method: "PATCH", body: request });
}

export function deleteTimeEntry(id: string, request: DeleteRequest): Promise<void> {
  return requestNoContent(`/time-entries/${id}`, { method: "DELETE", body: request });
}
