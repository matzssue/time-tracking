import {
  cutToMinute,
  hasWeekStarted,
  isExistingIsoWeek,
  type Temporal,
  type AuditAction,
  type IsoWeek,
  type RejectWeekRequest,
  type ReopenWeekRequest,
  type SubmittedWeek,
  type TimesheetStatus,
  type TimesheetWeek,
  type User,
  type WeekParams,
} from "@time-tracking/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { writeAuditRecord } from "../../audit/write-audit-record";
import {
  canChangeTimeData,
  canDecideWeek,
  canListTeam,
  canReadUserData,
  canReopenApprovedWeek,
  type Access,
  type Owner,
} from "../../authorization/policies";
import type { Clock } from "../../clock";
import type { Database, Transaction } from "../../db/client";
import { toDatabaseInstant } from "../../db/instants";
import { lockOwner } from "../../db/lock-owner";
import { timesheets, users } from "../../db/schema";
import { DomainError } from "../../errors";
import {
  findTimesheet,
  hasOpenWorkDay,
  loadTimesheetWeek,
  loadWeekTimes,
  type TimesheetRow,
} from "./queries";

type WeekChange = {
  tx: Transaction;
  actor: User;
  ownerId: string;
  week: IsoWeek;
  now: Temporal.Instant;
};

type TimesheetValues = Partial<typeof timesheets.$inferInsert>;

function ensureAllowed(access: Access): void {
  if (access === "forbidden") {
    throw new DomainError("FORBIDDEN");
  }
  if (access === "not_found") {
    throw new DomainError("NOT_FOUND");
  }
}

function requireExistingWeek(params: WeekParams): IsoWeek {
  const week = { isoYear: params.isoYear, isoWeek: params.isoWeek };
  if (!isExistingIsoWeek(week)) {
    throw new DomainError("INVALID_WEEK");
  }
  return week;
}

async function ensureCanReadOwner(tx: Transaction, actor: User, ownerId: string): Promise<void> {
  const owner: Owner | undefined = await tx.query.users.findFirst({
    columns: { id: true, role: true, managerId: true },
    where: eq(users.id, ownerId),
  });
  if (owner === undefined) {
    throw new DomainError("NOT_FOUND");
  }
  ensureAllowed(canReadUserData(actor, owner));
}

// The lock is on the week's owner, so an approval and the owner's own changes wait for each other.
async function changeWeek(
  db: Database,
  clock: Clock,
  actor: User,
  roleAccess: Access,
  params: WeekParams,
  applyChange: (change: WeekChange) => Promise<void>,
): Promise<TimesheetWeek> {
  ensureAllowed(roleAccess);
  const week = requireExistingWeek(params);
  return db.transaction(async (tx) => {
    await ensureCanReadOwner(tx, actor, params.userId);
    await lockOwner(tx, params.userId);
    const now = cutToMinute(clock.now());
    await applyChange({ tx, actor, ownerId: params.userId, week, now });
    return loadTimesheetWeek(tx, params.userId, week, now);
  });
}

async function moveTimesheet(
  change: WeekChange,
  fromStatus: TimesheetStatus,
  values: TimesheetValues,
): Promise<TimesheetRow> {
  const [timesheet] = await change.tx
    .update(timesheets)
    .set(values)
    .where(
      and(
        eq(timesheets.userId, change.ownerId),
        eq(timesheets.isoYear, change.week.isoYear),
        eq(timesheets.isoWeek, change.week.isoWeek),
        eq(timesheets.status, fromStatus),
      ),
    )
    .returning();
  if (timesheet === undefined) {
    throw new DomainError("INVALID_STATUS");
  }
  return timesheet;
}

async function insertTimesheet(
  change: WeekChange,
  values: TimesheetValues & { status: TimesheetStatus },
): Promise<TimesheetRow> {
  const [timesheet] = await change.tx
    .insert(timesheets)
    .values({ ...values, userId: change.ownerId, ...change.week })
    .returning();
  if (timesheet === undefined) {
    throw new Error("The timesheet was not inserted.");
  }
  return timesheet;
}

function auditTimesheet(
  change: WeekChange,
  timesheet: TimesheetRow,
  action: AuditAction,
  reason: string | null,
): Promise<void> {
  return writeAuditRecord(change.tx, {
    occurredAt: change.now,
    actorId: change.actor.id,
    subjectUserId: change.ownerId,
    action,
    entityId: timesheet.id,
    week: change.week,
    reason,
  });
}

function ensureWeekHasStarted(change: WeekChange): void {
  if (!hasWeekStarted(change.week, change.now)) {
    throw new DomainError("WEEK_IN_FUTURE");
  }
}

export async function getTimesheetWeek(
  db: Database,
  clock: Clock,
  actor: User,
  params: WeekParams,
): Promise<TimesheetWeek> {
  const week = requireExistingWeek(params);
  return db.transaction(
    async (tx) => {
      await ensureCanReadOwner(tx, actor, params.userId);
      return loadTimesheetWeek(tx, params.userId, week, cutToMinute(clock.now()));
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export async function submitWeek(
  db: Database,
  clock: Clock,
  actor: User,
  params: WeekParams,
): Promise<TimesheetWeek> {
  return changeWeek(
    db,
    clock,
    actor,
    canChangeTimeData(actor, params.userId),
    params,
    async (change) => {
      ensureWeekHasStarted(change);
      // O-12: clock-out skips the week check, which is only safe because an open work day blocks the submit.
      if (await hasOpenWorkDay(change.tx, change.ownerId, change.week)) {
        throw new DomainError("WORK_DAY_OPEN");
      }
      const submitted = {
        status: "submitted",
        submittedAt: toDatabaseInstant(change.now),
        rejectionComment: null,
      } as const;
      const existingTimesheet = await findTimesheet(change.tx, change.ownerId, change.week);
      const timesheet =
        existingTimesheet === undefined
          ? await insertTimesheet(change, submitted)
          : await moveTimesheet(change, "open", submitted);
      await auditTimesheet(change, timesheet, "timesheet.submitted", null);
    },
  );
}

export async function approveWeek(
  db: Database,
  clock: Clock,
  actor: User,
  params: WeekParams,
): Promise<TimesheetWeek> {
  return changeWeek(
    db,
    clock,
    actor,
    canDecideWeek(actor, params.userId),
    params,
    async (change) => {
      const { targetMinutes, actualMinutes } = await loadWeekTimes(
        change.tx,
        change.ownerId,
        change.week,
        change.now,
      );
      const timesheet = await moveTimesheet(change, "submitted", {
        status: "approved",
        decidedBy: change.actor.id,
        decidedAt: toDatabaseInstant(change.now),
        targetMinutes,
        actualMinutes,
      });
      await auditTimesheet(change, timesheet, "timesheet.approved", null);
    },
  );
}

export async function rejectWeek(
  db: Database,
  clock: Clock,
  actor: User,
  params: WeekParams,
  request: RejectWeekRequest,
): Promise<TimesheetWeek> {
  return changeWeek(
    db,
    clock,
    actor,
    canDecideWeek(actor, params.userId),
    params,
    async (change) => {
      const timesheet = await moveTimesheet(change, "submitted", {
        status: "rejected",
        decidedBy: change.actor.id,
        decidedAt: toDatabaseInstant(change.now),
        rejectionComment: request.comment,
      });
      await auditTimesheet(change, timesheet, "timesheet.rejected", request.comment);
    },
  );
}

export async function reopenApprovedWeek(
  db: Database,
  clock: Clock,
  actor: User,
  params: WeekParams,
  request: ReopenWeekRequest,
): Promise<TimesheetWeek> {
  return changeWeek(db, clock, actor, canReopenApprovedWeek(actor), params, async (change) => {
    const timesheet = await moveTimesheet(change, "approved", {
      status: "open",
      submittedAt: null,
      decidedBy: null,
      decidedAt: null,
      targetMinutes: null,
      actualMinutes: null,
    });
    await auditTimesheet(change, timesheet, "timesheet.reopened", request.reason);
  });
}

// O-28: the rejection comment stays on the open week until the next submit.
export async function reopenRejectedWeek(
  db: Database,
  clock: Clock,
  actor: User,
  params: WeekParams,
): Promise<TimesheetWeek> {
  return changeWeek(
    db,
    clock,
    actor,
    canChangeTimeData(actor, params.userId),
    params,
    async (change) => {
      const timesheet = await moveTimesheet(change, "rejected", {
        status: "open",
        submittedAt: null,
        decidedBy: null,
        decidedAt: null,
      });
      await auditTimesheet(change, timesheet, "timesheet.reopened_by_owner", null);
    },
  );
}

type SubmittedWeekRow = Omit<SubmittedWeek, "submittedAt"> & { submittedAt: Date | null };

function submittedWeekView(row: SubmittedWeekRow): SubmittedWeek {
  if (row.submittedAt === null) {
    throw new Error("A submitted timesheet has no submitted_at.");
  }
  return { ...row, submittedAt: row.submittedAt.toISOString() };
}

export async function listSubmittedWeeks(db: Database, actor: User): Promise<SubmittedWeek[]> {
  ensureAllowed(canListTeam(actor));
  const visibleOwners =
    actor.role === "admin"
      ? inArray(users.role, ["employee", "manager"])
      : eq(users.managerId, actor.id);

  const rows = await db
    .select({
      userId: timesheets.userId,
      userName: users.name,
      isoYear: timesheets.isoYear,
      isoWeek: timesheets.isoWeek,
      submittedAt: timesheets.submittedAt,
    })
    .from(timesheets)
    .innerJoin(users, eq(users.id, timesheets.userId))
    .where(and(eq(timesheets.status, "submitted"), visibleOwners))
    .orderBy(asc(timesheets.submittedAt));
  return rows.map(submittedWeekView);
}
