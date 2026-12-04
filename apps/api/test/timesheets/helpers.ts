import { Temporal, type IsoWeek } from "@time-tracking/shared";
import { and, asc, eq, like } from "drizzle-orm";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import type { Database } from "../../src/db/client";
import { auditLog, breaks, timeEntries, timesheets, workDays } from "../../src/db/schema";
import { login } from "../support/app";
import { utc } from "../support/database";
import type { createTeam } from "../support/fixtures";

export type { SubmittedWeek, TimesheetWeek } from "@time-tracking/shared";

export type Team = Awaited<ReturnType<typeof createTeam>>;
export type Week = IsoWeek;

export const W43: Week = { isoYear: 2026, isoWeek: 43 };
export const W48: Week = { isoYear: 2026, isoWeek: 48 };
export const W49: Week = { isoYear: 2026, isoWeek: 49 };
export const W50: Week = { isoYear: 2026, isoWeek: 50 };
export const W53: Week = { isoYear: 2026, isoWeek: 53 };

export const UNKNOWN_USER_ID = "00000000-0000-4000-8000-000000000000";
export const FULL_TIME = { weeklyMinutes: 2400, workingWeekdays: [1, 2, 3, 4, 5] };

type ErrorBody = { error: { code: string; message: string } };

export function iso(instant: string): string {
  return Temporal.Instant.from(instant).toString({ fractionalSecondDigits: 3 });
}

export type WeekAction = "submit" | "approve" | "reject" | "reopen" | "reopen-rejected";

export function weekUrl(userId: string, week: Week, action?: WeekAction): string {
  const base = `/api/timesheets/${userId}/${String(week.isoYear)}/${String(week.isoWeek)}`;
  return action === undefined ? base : `${base}/${action}`;
}

export type Session = {
  get(url: string): Promise<LightMyRequestResponse>;
  post(url: string, payload?: object): Promise<LightMyRequestResponse>;
};

export async function sessionOf(app: FastifyInstance, userId: string): Promise<Session> {
  const cookie = await login(app, userId);
  return {
    get: (url) => app.inject({ method: "GET", url, headers: { cookie } }),
    post: (url, payload) => app.inject({ method: "POST", url, headers: { cookie }, payload }),
  };
}

export function errorCodeOf(response: LightMyRequestResponse): string {
  return response.json<ErrorBody>().error.code;
}

export type InsertedWorkDay = { id: string; userId: string };

export async function insertWorkDay(
  db: Database,
  userId: string,
  clockedInAt: string,
  clockedOutAt: string | null,
): Promise<InsertedWorkDay> {
  const [row] = await db
    .insert(workDays)
    .values({
      userId,
      clockedInAt: utc(clockedInAt),
      clockedOutAt: clockedOutAt === null ? null : utc(clockedOutAt),
    })
    .returning();
  if (row === undefined) {
    throw new Error("The work day was not inserted.");
  }
  return { id: row.id, userId: row.userId };
}

export async function insertBreak(
  db: Database,
  workDay: InsertedWorkDay,
  startedAt: string,
  endedAt: string,
): Promise<string> {
  const [row] = await db
    .insert(breaks)
    .values({
      userId: workDay.userId,
      workDayId: workDay.id,
      startedAt: utc(startedAt),
      endedAt: utc(endedAt),
    })
    .returning();
  if (row === undefined) {
    throw new Error("The break was not inserted.");
  }
  return row.id;
}

export async function insertEntry(
  db: Database,
  workDay: InsertedWorkDay,
  booking: { projectId: string } | { category: "general" | "meeting" },
  startedAt: string,
  endedAt: string,
): Promise<string> {
  const [row] = await db
    .insert(timeEntries)
    .values({
      userId: workDay.userId,
      workDayId: workDay.id,
      ...booking,
      startedAt: utc(startedAt),
      endedAt: utc(endedAt),
    })
    .returning();
  if (row === undefined) {
    throw new Error("The entry was not inserted.");
  }
  return row.id;
}

const EARLIER_SUBMIT = "2026-11-20T10:00:00Z";
const EARLIER_DECISION = "2026-11-21T10:00:00Z";

export type TimesheetState =
  | { status: "open"; rejectionComment?: string }
  | { status: "submitted"; submittedAt?: string }
  | { status: "approved"; decidedBy: string; targetMinutes: number; actualMinutes: number }
  | { status: "rejected"; decidedBy: string; rejectionComment: string };

export async function insertTimesheet(
  db: Database,
  userId: string,
  week: Week,
  state: TimesheetState,
): Promise<string> {
  const base = { userId, ...week, status: state.status };
  const decided = { submittedAt: utc(EARLIER_SUBMIT), decidedAt: utc(EARLIER_DECISION) };
  const values = (() => {
    switch (state.status) {
      case "open":
        return { ...base, rejectionComment: state.rejectionComment ?? null };
      case "submitted":
        return { ...base, submittedAt: utc(state.submittedAt ?? EARLIER_SUBMIT) };
      case "approved":
        return {
          ...base,
          ...decided,
          decidedBy: state.decidedBy,
          targetMinutes: state.targetMinutes,
          actualMinutes: state.actualMinutes,
        };
      case "rejected":
        return {
          ...base,
          ...decided,
          decidedBy: state.decidedBy,
          rejectionComment: state.rejectionComment,
        };
    }
  })();
  const [row] = await db.insert(timesheets).values(values).returning();
  if (row === undefined) {
    throw new Error("The timesheet was not inserted.");
  }
  return row.id;
}

export type TimesheetRow = typeof timesheets.$inferSelect;

export async function timesheetOf(
  db: Database,
  userId: string,
  week: Week,
): Promise<TimesheetRow | undefined> {
  const [row] = await db
    .select()
    .from(timesheets)
    .where(
      and(
        eq(timesheets.userId, userId),
        eq(timesheets.isoYear, week.isoYear),
        eq(timesheets.isoWeek, week.isoWeek),
      ),
    );
  return row;
}

export type TimesheetAudit = {
  action: string;
  actorId: string;
  subjectUserId: string;
  entityId: string;
  isoYear: number | null;
  isoWeek: number | null;
  reason: string | null;
  occurredAt: string;
};

export async function timesheetAuditOf(db: Database, userId: string): Promise<TimesheetAudit[]> {
  const rows = await db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.subjectUserId, userId), like(auditLog.action, "timesheet.%")))
    .orderBy(asc(auditLog.id));
  return rows.map((row) => ({
    action: row.action,
    actorId: row.actorId,
    subjectUserId: row.subjectUserId,
    entityId: row.entityId,
    isoYear: row.isoYear,
    isoWeek: row.isoWeek,
    reason: row.reason,
    occurredAt: row.occurredAt.toISOString(),
  }));
}

export async function insertAudit(
  db: Database,
  values: {
    occurredAt: string;
    actorId: string;
    action: (typeof auditLog.$inferInsert)["action"];
    entityId: string;
    subjectUserId: string;
    week: Week;
    oldValue?: unknown;
    newValue?: unknown;
    reason?: string;
  },
): Promise<number> {
  const [row] = await db
    .insert(auditLog)
    .values({
      occurredAt: utc(values.occurredAt),
      actorId: values.actorId,
      action: values.action,
      entityId: values.entityId,
      subjectUserId: values.subjectUserId,
      isoYear: values.week.isoYear,
      isoWeek: values.week.isoWeek,
      oldValue: values.oldValue ?? null,
      newValue: values.newValue ?? null,
      reason: values.reason ?? null,
    })
    .returning();
  if (row === undefined) {
    throw new Error("The audit record was not inserted.");
  }
  return row.id;
}
