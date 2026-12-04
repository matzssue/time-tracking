import { Temporal } from "@time-tracking/shared";
import { sql } from "drizzle-orm";
import { DatabaseError } from "pg";
import { expect } from "vitest";
import type { Database } from "../../src/db/client";
import type { TestClock } from "./app";

export async function resetDatabase(db: Database): Promise<void> {
  await db.execute(sql`
    truncate audit_log, overtime_corrections, timesheets, time_entries, breaks, work_days,
      work_models, project_members, projects, users
    restart identity cascade
  `);
}

export async function resetApiTest({
  db,
  clock,
}: {
  db: Database;
  clock: TestClock;
}): Promise<void> {
  await resetDatabase(db);
  clock.reset();
}

export function utc(isoInstant: string): Date {
  return new Date(Temporal.Instant.from(isoInstant).epochMilliseconds);
}

export async function countConnectionsWaitingForALock(db: Database): Promise<number> {
  const result = await db.execute<{ waiting: number }>(sql`
    select count(*)::int as waiting from pg_stat_activity
    where datname = current_database() and wait_event_type = 'Lock'
  `);
  return result.rows[0]?.waiting ?? 0;
}

export function databaseErrorOf(error: unknown): DatabaseError {
  if (error instanceof Error && error.cause instanceof DatabaseError) {
    return error.cause;
  }
  throw new Error("Expected a database error wrapped by Drizzle.", { cause: error });
}

export async function expectViolation(
  query: PromiseLike<unknown>,
  constraint: string,
): Promise<void> {
  const error = await query.then(
    () => undefined,
    (rejection: unknown) => rejection,
  );
  if (error === undefined) {
    throw new Error(`Expected ${constraint} to reject the query, but it succeeded.`);
  }
  expect(databaseErrorOf(error).constraint).toBe(constraint);
}
