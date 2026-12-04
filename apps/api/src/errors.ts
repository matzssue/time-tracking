import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { DatabaseError } from "pg";

const errorDefinitions = {
  VALIDATION_FAILED: { statusCode: 400, message: "The request is not valid." },
  REQUEST_REJECTED: { statusCode: 400, message: "The request could not be processed." },
  INVALID_TIME_RANGE: {
    statusCode: 400,
    message: "The end must be at least one minute after the start.",
  },
  TIME_IN_FUTURE: { statusCode: 400, message: "The time cannot end in the future." },
  INVALID_WEEK: { statusCode: 400, message: "This ISO week does not exist." },
  WEEK_IN_FUTURE: { statusCode: 400, message: "This week has not started yet." },
  UNAUTHENTICATED: { statusCode: 401, message: "Sign in to continue." },
  FORBIDDEN: { statusCode: 403, message: "Your role does not allow this action." },
  NOT_FOUND: { statusCode: 404, message: "The requested resource was not found." },
  CONFLICT: { statusCode: 409, message: "The change conflicts with data that is already saved." },
  CONCURRENT_CHANGE: {
    statusCode: 409,
    message: "The same data was changed at the same time. Try again.",
  },
  ALREADY_CLOCKED_IN: { statusCode: 409, message: "You are already clocked in." },
  NOT_CLOCKED_IN: { statusCode: 409, message: "Clock in first." },
  TIMER_ALREADY_RUNNING: { statusCode: 409, message: "A timer is already running." },
  NO_RUNNING_TIMER: { statusCode: 409, message: "No timer is running." },
  BREAK_ALREADY_RUNNING: { statusCode: 409, message: "A break is already running." },
  NO_RUNNING_BREAK: { statusCode: 409, message: "No break is running." },
  WEEK_LOCKED: {
    statusCode: 409,
    message: "This week is not open, so its time cannot be changed.",
  },
  WORK_DAY_OPEN: {
    statusCode: 409,
    message: "A work day in this week is still open. Clock out first.",
  },
  INVALID_STATUS: {
    statusCode: 409,
    message: "The week is not in the status this action needs.",
  },
  TIME_OVERLAP: {
    statusCode: 409,
    message: "The time overlaps another record that is already saved.",
  },
  RECORD_RUNNING: { statusCode: 409, message: "This record is still running. Stop it first." },
  OUTSIDE_WORK_DAY: {
    statusCode: 409,
    message: "Breaks and entries must lie inside one work day.",
  },
  WORK_DAY_NOT_EMPTY: {
    statusCode: 409,
    message: "Delete the breaks and entries of this work day first.",
  },
  WEEK_CHANGE_NOT_ALLOWED: {
    statusCode: 409,
    message: "A record cannot move into another week. Delete it and add a new one.",
  },
  INTERNAL_ERROR: { statusCode: 500, message: "Something went wrong. Try again later." },
} as const;

export type ErrorCode = keyof typeof errorDefinitions;

const errorCodeByConstraint: Partial<Record<string, ErrorCode>> = {
  work_days_one_open_per_user: "ALREADY_CLOCKED_IN",
  time_entries_one_running_per_user: "TIMER_ALREADY_RUNNING",
  breaks_one_running_per_user: "BREAK_ALREADY_RUNNING",
  work_days_no_overlap: "TIME_OVERLAP",
  breaks_no_overlap: "TIME_OVERLAP",
  time_entries_no_overlap: "TIME_OVERLAP",
};

const errorCodeBySqlState: Partial<Record<string, ErrorCode>> = {
  "23505": "CONFLICT",
  "23P01": "CONFLICT",
  "23503": "CONFLICT",
  "23001": "CONFLICT",
  "23514": "VALIDATION_FAILED",
  "40P01": "CONCURRENT_CHANGE",
  "40001": "CONCURRENT_CHANGE",
};

export class DomainError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string = errorDefinitions[code].message) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}

type ErrorResponse = {
  code: ErrorCode;
  message?: string;
  statusCode?: number;
  issues?: unknown;
};

function sendError(
  reply: FastifyReply,
  {
    code,
    message = errorDefinitions[code].message,
    statusCode = errorDefinitions[code].statusCode,
    issues,
  }: ErrorResponse,
): void {
  void reply.status(statusCode).send({ error: { code, message, issues } });
}

function findDatabaseErrorCode(error: unknown): ErrorCode | undefined {
  if (!(error instanceof Error) || !(error.cause instanceof DatabaseError)) {
    return undefined;
  }
  const { constraint, code: sqlState } = error.cause;
  const codeForConstraint =
    constraint === undefined ? undefined : errorCodeByConstraint[constraint];
  const codeForSqlState = sqlState === undefined ? undefined : errorCodeBySqlState[sqlState];
  return codeForConstraint ?? codeForSqlState;
}

function isClientError(error: FastifyError): error is FastifyError & { statusCode: number } {
  return error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500;
}

export function handleError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof DomainError) {
    sendError(reply, { code: error.code, message: error.message });
    return;
  }

  if (hasZodFastifySchemaValidationErrors(error)) {
    const issues = error.validation.map(({ instancePath, message }) => ({
      path: instancePath,
      message,
    }));
    sendError(reply, { code: "VALIDATION_FAILED", issues });
    return;
  }

  const databaseErrorCode = findDatabaseErrorCode(error);
  if (databaseErrorCode !== undefined) {
    sendError(reply, { code: databaseErrorCode });
    return;
  }

  if (isClientError(error)) {
    sendError(reply, {
      code: "REQUEST_REJECTED",
      message: error.message,
      statusCode: error.statusCode,
    });
    return;
  }

  request.log.error(error);
  sendError(reply, { code: "INTERNAL_ERROR" });
}

export function handleNotFound(_request: FastifyRequest, reply: FastifyReply): void {
  sendError(reply, { code: "NOT_FOUND" });
}
