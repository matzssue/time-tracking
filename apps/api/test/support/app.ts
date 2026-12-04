import { Temporal } from "@time-tracking/shared";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase, type Database } from "../../src/db/client";

const TEST_SESSION_SECRET = "test-session-secret-with-at-least-32-characters";
const DEFAULT_NOW = "2026-12-02T08:00:00Z";

export type TestClock = {
  now(): Temporal.Instant;
  set(instant: string): void;
  advanceMinutes(minutes: number): void;
  reset(): void;
};

function createTestClock(): TestClock {
  let currentInstant = Temporal.Instant.from(DEFAULT_NOW);
  return {
    now: () => currentInstant,
    set: (instant) => {
      currentInstant = Temporal.Instant.from(instant);
    },
    advanceMinutes: (minutes) => {
      currentInstant = currentInstant.add({ minutes });
    },
    reset: () => {
      currentInstant = Temporal.Instant.from(DEFAULT_NOW);
    },
  };
}

export async function createTestApp(): Promise<{
  app: FastifyInstance;
  db: Database;
  clock: TestClock;
}> {
  const db = createDatabase(loadTestDatabaseUrl());
  const clock = createTestClock();
  const app = buildApp({ db, clock, sessionSecret: TEST_SESSION_SECRET, secureCookies: false });
  app.addHook("onClose", async () => {
    await db.$client.end();
  });
  await app.ready();
  return { app, db, clock };
}

export async function login(app: FastifyInstance, userId: string): Promise<string> {
  const response = await app.inject({ method: "POST", url: "/api/auth/login", body: { userId } });
  const sessionCookie = response.cookies.find((cookie) => cookie.name === "session");
  if (response.statusCode !== 204 || sessionCookie === undefined) {
    throw new Error(`Login as ${userId} failed with status ${String(response.statusCode)}.`);
  }
  return `${sessionCookie.name}=${sessionCookie.value}`;
}
