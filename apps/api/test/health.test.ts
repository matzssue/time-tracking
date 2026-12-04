import { Temporal } from "@time-tracking/shared";
import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { loadTestDatabaseUrl } from "../src/config";
import { createDatabase } from "../src/db/client";

const db = createDatabase(loadTestDatabaseUrl());
const fixedClock = { now: () => Temporal.Instant.from("2026-12-04T09:00:00Z") };
const app = buildApp({ db, clock: fixedClock });

afterAll(async () => {
  await app.close();
  await db.$client.end();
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
