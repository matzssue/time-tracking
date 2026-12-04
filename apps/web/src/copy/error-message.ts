import { ApiError } from "../api/client";

const messageByCode: Partial<Record<string, string>> = {
  UNAUTHENTICATED: "Your session has ended. Sign in again.",
  ALREADY_CLOCKED_IN: "You are already clocked in. Reload the page to see the current state.",
  NOT_CLOCKED_IN: "You are not clocked in. Clock in first.",
  NO_RUNNING_TIMER: "No timer is running. Reload the page to see the current state.",
  BREAK_ALREADY_RUNNING: "A break is already running.",
  NO_RUNNING_BREAK: "No break is running. Reload the page to see the current state.",
  WEEK_LOCKED: "This week is submitted or approved and can't be changed.",
  WORK_DAY_OPEN:
    "A work day in this week is still open. Clock out on My day, then submit the week.",
  WEEK_IN_FUTURE: "This week has not started yet, so it can't be submitted.",
  INVALID_STATUS: "The week's status has changed. Reload the page to see it.",
  CONCURRENT_CHANGE: "Your time was changed at the same moment somewhere else. Try again.",
  NOT_FOUND: "This could not be found. It may not exist or may not be yours.",
};

const connectionMessage = "The server could not be reached. Check your connection and try again.";
const unknownFailureMessage = "Something went wrong. Try again.";

export function errorMessageFor(error: unknown): string {
  if (error instanceof ApiError) {
    return messageByCode[error.code] ?? error.message;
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
