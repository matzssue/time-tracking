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

function wrapPostgresError(sqlState: string): DrizzleQueryError {
  const databaseError = new DatabaseError("violates a constraint", 0, "error");
  databaseError.code = sqlState;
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

  it("hides the details of an unexpected error behind 500 INTERNAL_ERROR", async () => {
    app = buildAppThrowing(new Error("connection string with a password"));

    const response = await app.inject({ method: "POST", url: "/test", body: { name: "a" } });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Try again later." },
    });
  });
});
