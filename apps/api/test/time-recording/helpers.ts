import type { Break, TimeEntry, Today, WorkDay } from "@time-tracking/shared";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import type { Database } from "../../src/db/client";
import { auditLog, breaks, timeEntries, timesheets, workDays } from "../../src/db/schema";
import { login } from "../support/app";

export const CLOCK_IN = "/api/work-days/clock-in";
export const CLOCK_OUT = "/api/work-days/clock-out";
export const TIMER_START = "/api/timer/start";
export const TIMER_STOP = "/api/timer/stop";
export const BREAK_START = "/api/breaks/start";
export const BREAK_END = "/api/breaks/end";
export const TODAY = "/api/today";

export type ErrorBody = { error: { code: string; message: string } };

export const EMPTY_TODAY: Today = {
  workDay: null,
  runningEntry: null,
  runningBreak: null,
  netMinutes: 0,
};

export type AuditRecord = {
  action: string;
  entityId: string;
  actorId: string;
  subjectUserId: string;
  isoYear: number | null;
  isoWeek: number | null;
  occurredAt: string;
};

export type RowCounts = { workDays: number; timeEntries: number; breaks: number; auditLog: number };

export type Session = {
  post(url: string, payload?: object): Promise<LightMyRequestResponse>;
  get(url: string): Promise<LightMyRequestResponse>;
};

export async function sessionOf(app: FastifyInstance, userId: string): Promise<Session> {
  const cookie = await login(app, userId);
  return {
    post: (url, payload) => app.inject({ method: "POST", url, headers: { cookie }, payload }),
    get: (url) => app.inject({ method: "GET", url, headers: { cookie } }),
  };
}

export function errorCodeOf(response: LightMyRequestResponse): string {
  return response.json<ErrorBody>().error.code;
}

function isoOrNull(instant: Date | null): string | null {
  return instant === null ? null : instant.toISOString();
}

export async function workDaysOf(db: Database, userId: string): Promise<WorkDay[]> {
  const rows = await db
    .select()
    .from(workDays)
    .where(eq(workDays.userId, userId))
    .orderBy(asc(workDays.clockedInAt));
  return rows.map((row) => ({
    id: row.id,
    clockedInAt: row.clockedInAt.toISOString(),
    clockedOutAt: isoOrNull(row.clockedOutAt),
  }));
}

export async function entriesOf(db: Database, userId: string): Promise<TimeEntry[]> {
  const rows = await db
    .select()
    .from(timeEntries)
    .where(eq(timeEntries.userId, userId))
    .orderBy(asc(timeEntries.startedAt));
  return rows.map((row) => ({
    id: row.id,
    workDayId: row.workDayId,
    projectId: row.projectId,
    category: row.category,
    startedAt: row.startedAt.toISOString(),
    endedAt: isoOrNull(row.endedAt),
  }));
}

export async function breaksOf(db: Database, userId: string): Promise<Break[]> {
  const rows = await db
    .select()
    .from(breaks)
    .where(eq(breaks.userId, userId))
    .orderBy(asc(breaks.startedAt));
  return rows.map((row) => ({
    id: row.id,
    workDayId: row.workDayId,
    startedAt: row.startedAt.toISOString(),
    endedAt: isoOrNull(row.endedAt),
  }));
}

export async function auditOf(db: Database, subjectUserId: string): Promise<AuditRecord[]> {
  const rows = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.subjectUserId, subjectUserId))
    .orderBy(asc(auditLog.id));
  return rows.map((row) => ({
    action: row.action,
    entityId: row.entityId,
    actorId: row.actorId,
    subjectUserId: row.subjectUserId,
    isoYear: row.isoYear,
    isoWeek: row.isoWeek,
    occurredAt: row.occurredAt.toISOString(),
  }));
}

export async function auditActionsOf(db: Database, subjectUserId: string): Promise<string[]> {
  const rows = await auditOf(db, subjectUserId);
  return rows.map((row) => row.action);
}

export async function rowCounts(db: Database): Promise<RowCounts> {
  return {
    workDays: await db.$count(workDays),
    timeEntries: await db.$count(timeEntries),
    breaks: await db.$count(breaks),
    auditLog: await db.$count(auditLog),
  };
}

const SUBMITTED_AT = new Date("2026-01-01T00:00:00.000Z");
const DECIDED_AT = new Date("2026-01-02T00:00:00.000Z");

export const LOCKED_STATUSES = ["submitted", "approved", "rejected"] as const;
export type LockedStatus = (typeof LOCKED_STATUSES)[number];

export type WeekLock = {
  userId: string;
  isoYear: number;
  isoWeek: number;
  status: LockedStatus;
  deciderId: string;
};

export async function lockWeek(db: Database, lock: WeekLock): Promise<void> {
  const week = {
    userId: lock.userId,
    isoYear: lock.isoYear,
    isoWeek: lock.isoWeek,
    submittedAt: SUBMITTED_AT,
  };
  const decision = { decidedBy: lock.deciderId, decidedAt: DECIDED_AT };
  switch (lock.status) {
    case "submitted":
      await db.insert(timesheets).values({ ...week, status: "submitted" });
      return;
    case "approved":
      await db.insert(timesheets).values({
        ...week,
        ...decision,
        status: "approved",
        targetMinutes: 2400,
        actualMinutes: 2400,
      });
      return;
    case "rejected":
      await db.insert(timesheets).values({
        ...week,
        ...decision,
        status: "rejected",
        rejectionComment: "Friday is missing.",
      });
      return;
  }
}
