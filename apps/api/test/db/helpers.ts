import { Temporal } from "@time-tracking/shared";
import { sql } from "drizzle-orm";
import { DatabaseError } from "pg";
import { expect } from "vitest";
import type { Database } from "../../src/db/client";
import { projects, users, workDays } from "../../src/db/schema";

type User = typeof users.$inferSelect;
type Project = typeof projects.$inferSelect;
type WorkDay = typeof workDays.$inferSelect;

export function utc(isoInstant: string): Date {
  return new Date(Temporal.Instant.from(isoInstant).epochMilliseconds);
}

export async function emptyAllTables(db: Database): Promise<void> {
  await db.execute(sql`
    truncate audit_log, overtime_corrections, timesheets, time_entries, breaks, work_days,
      work_models, project_members, projects, users
    restart identity cascade
  `);
}

export async function createManager(db: Database, name = "Manager"): Promise<User> {
  const [manager] = await db.insert(users).values({ name, role: "manager" }).returning();
  if (manager === undefined) {
    throw new Error("The manager was not inserted.");
  }
  return manager;
}

export async function createEmployee(db: Database, name = "Employee"): Promise<User> {
  const manager = await createManager(db, `Manager of ${name}`);
  const [employee] = await db
    .insert(users)
    .values({ name, role: "employee", managerId: manager.id })
    .returning();
  if (employee === undefined) {
    throw new Error("The employee was not inserted.");
  }
  return employee;
}

export async function createProject(db: Database, name = "Harbour Bridge"): Promise<Project> {
  const [project] = await db.insert(projects).values({ name }).returning();
  if (project === undefined) {
    throw new Error("The project was not inserted.");
  }
  return project;
}

export async function createWorkDay(
  db: Database,
  userId: string,
  clockedInAt: string,
  clockedOutAt: string | null,
): Promise<WorkDay> {
  const [workDay] = await db
    .insert(workDays)
    .values({
      userId,
      clockedInAt: utc(clockedInAt),
      clockedOutAt: clockedOutAt === null ? null : utc(clockedOutAt),
    })
    .returning();
  if (workDay === undefined) {
    throw new Error("The work day was not inserted.");
  }
  return workDay;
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
