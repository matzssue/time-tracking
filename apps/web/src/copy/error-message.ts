import { ApiError } from "../api/client";

const messageByCode: Partial<Record<string, string>> = {
  UNAUTHENTICATED: "Your session has ended. Sign in again.",
  ALREADY_CLOCKED_IN: "You are already clocked in. Reload the page to see the current state.",
  NOT_CLOCKED_IN: "You are not clocked in. Clock in first.",
  NO_RUNNING_TIMER: "No timer is running. Reload the page to see the current state.",
  BREAK_ALREADY_RUNNING: "A break is already running.",
  NO_RUNNING_BREAK: "No break is running. Reload the page to see the current state.",
  WEEK_LOCKED:
    "This week is submitted, approved or rejected, so its time can't be changed. Open My week to see why.",
  WORK_DAY_OPEN:
    "A work day in this week is still open. Clock out on My day, then submit the week.",
  WEEK_IN_FUTURE: "This week has not started yet, so it can't be submitted.",
  INVALID_STATUS: "The week's status has changed. Reload the page to see it.",
  CONCURRENT_CHANGE: "Your time was changed at the same moment somewhere else. Try again.",
  NOT_FOUND: "This could not be found. It may not exist or may not be yours.",
  VALIDATION_FAILED: "Some fields are not valid. Check them and try again.",
  INVALID_TIME_RANGE: "The end must be at least one minute after the start.",
  TIME_IN_FUTURE: "The end is in the future. Record only time you have already worked.",
  TIME_OVERLAP: "This time overlaps another record of yours. Check the other records of the day.",
  OUTSIDE_WORK_DAY:
    "Breaks and entries must lie inside their work day. Check the times, or change the work day first.",
  WORK_DAY_NOT_EMPTY:
    "This work day still has breaks or entries. Delete them first, then delete the work day.",
  WEEK_CHANGE_NOT_ALLOWED:
    "A work day can't move to another week. Delete it here and add it in the other week.",
  RECORD_RUNNING: "Stop it on My day first, then change it.",
  CONFLICT: "This conflicts with data that is already saved. Reload the page and try again.",
  FORBIDDEN: "Your role can't do this.",
  INVALID_WEEK: "This ISO week does not exist.",
};

// A form throws this before anything is sent, with a message written for the user.
export class FormInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormInputError";
  }
}

const connectionMessage = "The server could not be reached. Check your connection and try again.";
const unknownFailureMessage = "Something went wrong. Try again.";

export function errorMessageFor(error: unknown): string {
  if (error instanceof ApiError) {
    return messageByCode[error.code] ?? error.message;
  }
  if (error instanceof FormInputError) {
    return error.message;
  }
  // fetch rejects with a TypeError when the request never reached the server.
  if (error instanceof TypeError) {
    return connectionMessage;
  }
  return unknownFailureMessage;
}

export function isSignedOutError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "UNAUTHENTICATED";
}
