import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "./support/app";
import { resetApiTest } from "./support/database";

const { app, db, clock } = await createTestApp();

beforeEach(async () => {
  await resetApiTest({ db, clock });
});

afterAll(async () => {
  await app.close();
});

describe("GET /api/health", () => {
  it("returns ok when the database answers", async () => {
    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("answers an unknown route with 404 in the shared error shape", async () => {
    const response = await app.inject({ method: "GET", url: "/api/does-not-exist" });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "The requested resource was not found." },
    });
  });
});
