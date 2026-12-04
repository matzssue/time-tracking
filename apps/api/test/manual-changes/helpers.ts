import {
  COMPANY_TIME_ZONE,
  Temporal,
  type EntryCategory,
  type IsoWeek,
} from "@time-tracking/shared";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { expect } from "vitest";
import type { Database } from "../../src/db/client";
import { auditLog, breaks, timeEntries, timesheets, workDays } from "../../src/db/schema";

export const NOW = "2026-12-02T08:00:00.000Z";
export const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

type WorkDayRow = typeof workDays.$inferSelect;
type BreakRow = typeof breaks.$inferSelect;
type TimeEntryRow = typeof timeEntries.$inferSelect;

export type WorkDayShape = { id: string; clockedInAt: string; clockedOutAt: string | null };
export type BreakShape = {
  id: string;
  workDayId: string;
  startedAt: string;
  endedAt: string | null;
};
export type TimeEntryShape = {
  id: string;
  workDayId: string;
  projectId: string | null;
  category: EntryCategory | null;
  startedAt: string;
  endedAt: string | null;
};

export function berlin(localDateTime: string): string {
  const instant = Temporal.PlainDateTime.from(localDateTime)
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
  return new Date(instant.epochMilliseconds).toISOString();
}

export function send(
  app: Pick<FastifyInstance, "inject">,
  cookie: string | undefined,
  method: "POST" | "PATCH" | "DELETE",
  url: string,
  payload: object,
): Promise<LightMyRequestResponse> {
  return app.inject({ method, url, payload, headers: cookie === undefined ? {} : { cookie } });
}

export function expectError(
  response: LightMyRequestResponse,
  statusCode: number,
  code: string,
): void {
  expect({ statusCode: response.statusCode, body: response.json<unknown>() }).toMatchObject({
    statusCode,
    body: { error: { code } },
  });
}

function firstRow<Row>(rows: Row[]): Row {
  const [row] = rows;
  if (row === undefined) {
    throw new Error("The row was not inserted.");
  }
  return row;
}

function optionalDate(instant: string | null): Date | null {
  return instant === null ? null : new Date(instant);
}

function optionalIso(date: Date | null): string | null {
  return date === null ? null : date.toISOString();
}

export async function insertWorkDay(
  db: Database,
  userId: string,
  clockedInAt: string,
  clockedOutAt: string | null,
): Promise<WorkDayRow> {
  const rows = await db
    .insert(workDays)
    .values({
      userId,
      clockedInAt: new Date(clockedInAt),
      clockedOutAt: optionalDate(clockedOutAt),
    })
    .returning();
  return firstRow(rows);
}

export async function insertBreak(
  db: Database,
  workDay: WorkDayRow,
  startedAt: string,
  endedAt: string | null,
): Promise<BreakRow> {
  const rows = await db
    .insert(breaks)
    .values({
      userId: workDay.userId,
      workDayId: workDay.id,
      startedAt: new Date(startedAt),
      endedAt: optionalDate(endedAt),
    })
    .returning();
  return firstRow(rows);
}

export async function insertTimeEntry(
  db: Database,
  workDay: WorkDayRow,
  startedAt: string,
  endedAt: string | null,
  bookedOn: { projectId: string } | { category: EntryCategory },
): Promise<TimeEntryRow> {
  const rows = await db
    .insert(timeEntries)
    .values({
      userId: workDay.userId,
      workDayId: workDay.id,
      startedAt: new Date(startedAt),
      endedAt: optionalDate(endedAt),
      ...bookedOn,
    })
    .returning();
  return firstRow(rows);
}

export async function insertLockedTimesheet(
  db: Database,
  userId: string,
  week: IsoWeek,
  status: "submitted" | "approved" | "rejected",
  deciderId: string,
): Promise<void> {
  const submitted = { submittedAt: new Date(NOW) };
  const decided = { ...submitted, decidedBy: deciderId, decidedAt: new Date(NOW) };
  const fieldsByStatus = {
    submitted,
    approved: { ...decided, targetMinutes: 2400, actualMinutes: 2400 },
    rejected: { ...decided, rejectionComment: "Friday is missing." },
  };
  await db.insert(timesheets).values({ userId, ...week, status, ...fieldsByStatus[status] });
}

export function workDayShape(row: WorkDayRow): WorkDayShape {
  return {
    id: row.id,
    clockedInAt: row.clockedInAt.toISOString(),
    clockedOutAt: optionalIso(row.clockedOutAt),
  };
}

export function breakShape(row: BreakRow): BreakShape {
  return {
    id: row.id,
    workDayId: row.workDayId,
    startedAt: row.startedAt.toISOString(),
    endedAt: optionalIso(row.endedAt),
  };
}

export function timeEntryShape(row: TimeEntryRow): TimeEntryShape {
  return {
    id: row.id,
    workDayId: row.workDayId,
    projectId: row.projectId,
    category: row.category,
    startedAt: row.startedAt.toISOString(),
    endedAt: optionalIso(row.endedAt),
  };
}

export async function findWorkDay(db: Database, id: string): Promise<WorkDayRow | undefined> {
  const [row] = await db.select().from(workDays).where(eq(workDays.id, id));
  return row;
}

export async function findBreak(db: Database, id: string): Promise<BreakRow | undefined> {
  const [row] = await db.select().from(breaks).where(eq(breaks.id, id));
  return row;
}

export async function findTimeEntry(db: Database, id: string): Promise<TimeEntryRow | undefined> {
  const [row] = await db.select().from(timeEntries).where(eq(timeEntries.id, id));
  return row;
}

export function workDaysOf(db: Database, userId: string): Promise<WorkDayRow[]> {
  return db.select().from(workDays).where(eq(workDays.userId, userId));
}

export function breaksOf(db: Database, userId: string): Promise<BreakRow[]> {
  return db.select().from(breaks).where(eq(breaks.userId, userId));
}

export function timeEntriesOf(db: Database, userId: string): Promise<TimeEntryRow[]> {
  return db.select().from(timeEntries).where(eq(timeEntries.userId, userId));
}

export function auditRecords(db: Database): Promise<(typeof auditLog.$inferSelect)[]> {
  return db.select().from(auditLog).orderBy(asc(auditLog.id));
}
