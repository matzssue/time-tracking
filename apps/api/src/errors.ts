import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { DatabaseError } from "pg";

const errorDefinitions = {
  VALIDATION_FAILED: { statusCode: 400, message: "The request is not valid." },
  REQUEST_REJECTED: { statusCode: 400, message: "The request could not be processed." },
  NOT_FOUND: { statusCode: 404, message: "The requested resource was not found." },
  CONFLICT: { statusCode: 409, message: "The change conflicts with data that is already saved." },
  INTERNAL_ERROR: { statusCode: 500, message: "Something went wrong. Try again later." },
} as const;

export type ErrorCode = keyof typeof errorDefinitions;

const errorCodeByConstraint: Partial<Record<string, ErrorCode>> = {};

const errorCodeBySqlState: Partial<Record<string, ErrorCode>> = {
  "23505": "CONFLICT",
  "23P01": "CONFLICT",
  "23503": "CONFLICT",
  "23514": "VALIDATION_FAILED",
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
