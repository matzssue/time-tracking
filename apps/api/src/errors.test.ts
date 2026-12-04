import Fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { DomainError, handleError } from "./errors";

function wrapPostgresError(sqlState: string, constraint?: string): DrizzleQueryError {
  const databaseError = new DatabaseError("violates a constraint", 0, "error");
  databaseError.code = sqlState;
  databaseError.constraint = constraint;
  return new DrizzleQueryError("insert into example values ($1)", [1], databaseError);
}

function buildAppThrowing(error: unknown): FastifyInstance {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(handleError);
  app
    .withTypeProvider<ZodTypeProvider>()
    .post("/test", { schema: { body: z.object({ name: z.string() }) } }, () => {
      throw error;
    });
  return app;
}

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
});

describe("error handler", () => {
  it("sends a DomainError with the status of its code", async () => {
    app = buildAppThrowing(new DomainError("NOT_FOUND"));

    const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "The requested resource was not found." },
    });
  });

  it("answers a body that does not match the schema with 400 VALIDATION_FAILED and the issues", async () => {
    app = buildAppThrowing(new Error("never reached"));

    const response = await app.inject({ method: "POST", url: "/test", body: { name: 1 } });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: { code: "VALIDATION_FAILED", issues: [{ path: "/name" }] },
    });
  });

  it("answers malformed JSON with 400 REQUEST_REJECTED", async () => {
    app = buildAppThrowing(new Error("never reached"));

    const response = await app.inject({
      method: "POST",
      url: "/test",
      headers: { "content-type": "application/json" },
      body: "{",
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "REQUEST_REJECTED" } });
  });

  it("keeps the status of other Fastify client errors, such as 415 for an unsupported content type", async () => {
    app = buildAppThrowing(new Error("never reached"));

    const response = await app.inject({
      method: "POST",
      url: "/test",
      headers: { "content-type": "text/xml" },
      body: "<name>a</name>",
    });

    expect(response.statusCode).toBe(415);
    expect(response.json()).toMatchObject({ error: { code: "REQUEST_REJECTED" } });
  });

  it.each([
    { postgresCode: "23505", constraint: "unique", statusCode: 409, code: "CONFLICT" },
    { postgresCode: "23P01", constraint: "exclusion", statusCode: 409, code: "CONFLICT" },
    { postgresCode: "23503", constraint: "foreign key", statusCode: 409, code: "CONFLICT" },
    { postgresCode: "23001", constraint: "restricted delete", statusCode: 409, code: "CONFLICT" },
    { postgresCode: "23514", constraint: "check", statusCode: 400, code: "VALIDATION_FAILED" },
  ])(
    "maps a $constraint violation ($postgresCode) wrapped by Drizzle to $statusCode",
    async ({ postgresCode, statusCode, code }) => {
      app = buildAppThrowing(wrapPostgresError(postgresCode));

      const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

      expect(response.statusCode).toBe(statusCode);
      expect(response.json()).toMatchObject({ error: { code } });
    },
  );

  it.each([
    { postgresCode: "40P01", failure: "deadlock" },
    { postgresCode: "40001", failure: "serialization failure" },
  ])(
    "answers a $failure ($postgresCode) with 409 CONCURRENT_CHANGE so the client can try again",
    async ({ postgresCode }) => {
      app = buildAppThrowing(wrapPostgresError(postgresCode));

      const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: "CONCURRENT_CHANGE" } });
    },
  );

  it.each([
    {
      postgresCode: "23505",
      constraint: "work_days_one_open_per_user",
      code: "ALREADY_CLOCKED_IN",
    },
    {
      postgresCode: "23505",
      constraint: "time_entries_one_running_per_user",
      code: "TIMER_ALREADY_RUNNING",
    },
    {
      postgresCode: "23505",
      constraint: "breaks_one_running_per_user",
      code: "BREAK_ALREADY_RUNNING",
    },
    { postgresCode: "23P01", constraint: "work_days_no_overlap", code: "TIME_OVERLAP" },
    { postgresCode: "23P01", constraint: "breaks_no_overlap", code: "TIME_OVERLAP" },
    { postgresCode: "23P01", constraint: "time_entries_no_overlap", code: "TIME_OVERLAP" },
  ])(
    "maps the named constraint $constraint to 409 $code before looking at the SQLSTATE",
    async ({ postgresCode, constraint, code }) => {
      app = buildAppThrowing(wrapPostgresError(postgresCode, constraint));

      const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code } });
    },
  );

  it("falls back to the SQLSTATE for a constraint without its own error code", async () => {
    app = buildAppThrowing(wrapPostgresError("23505", "projects_name_unique"));

    const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: { code: "CONFLICT" } });
  });

  it("hides the details of an unexpected error behind 500 INTERNAL_ERROR", async () => {
    app = buildAppThrowing(new Error("connection string with a password"));

    const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Try again later." },
    });
  });
});
