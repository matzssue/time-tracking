import type { AuditAction } from "@time-tracking/shared";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { auditLog, users } from "../../src/db/schema";
import { expectViolation, resetDatabase, utc } from "../support/database";

const db = createDatabase(loadTestDatabaseUrl());

const MANAGER_ID = "00000000-0000-4000-8000-000000000001";
const EMPLOYEE_ID = "00000000-0000-4000-8000-000000000002";
const ADMIN_ID = "00000000-0000-4000-8000-000000000003";
const ENTITY_ID = "00000000-0000-4000-8000-0000000000aa";

const ACTIONS_REQUIRING_REASON = [
  "work_day.created",
  "work_day.updated",
  "work_day.deleted",
  "break.created",
  "break.updated",
  "break.deleted",
  "time_entry.created",
  "time_entry.updated",
  "time_entry.deleted",
  "timesheet.rejected",
  "timesheet.reopened",
  "overtime.corrected",
] as const satisfies readonly AuditAction[];

const ACTIONS_WITHOUT_REASON = [
  "work_day.clocked_in",
  "work_day.clocked_out",
  "work_day.discarded",
  "break.started",
  "break.ended",
  "break.discarded",
  "time_entry.started",
  "time_entry.stopped",
  "time_entry.discarded",
  "timesheet.submitted",
  "timesheet.approved",
  "timesheet.reopened_by_owner",
] as const satisfies readonly AuditAction[];

beforeEach(async () => {
  await resetDatabase(db);
  await db.insert(users).values([
    { id: MANAGER_ID, name: "Manager", role: "manager" },
    { id: EMPLOYEE_ID, name: "Employee", role: "employee", managerId: MANAGER_ID },
    { id: ADMIN_ID, name: "Admin", role: "admin" },
  ]);
});

afterAll(async () => {
  await db.$client.end();
});

function auditRecord(
  values: Partial<typeof auditLog.$inferInsert> & { action: AuditAction },
): typeof auditLog.$inferInsert {
  return {
    occurredAt: utc("2026-12-01T07:00Z"),
    actorId: EMPLOYEE_ID,
    entityId: ENTITY_ID,
    subjectUserId: EMPLOYEE_ID,
    isoYear: 2026,
    isoWeek: 49,
    ...values,
  };
}

const correctionByAdmin = auditRecord({
  action: "overtime.corrected",
  actorId: ADMIN_ID,
  isoYear: null,
  isoWeek: null,
  reason: "Saturday shift agreed with the site manager.",
});

describe("audit_log", () => {
  it("R-4.8.8 R-4.8.9 R-4.8.10 accepts a clock-in record with the actor, the time and the new value", async () => {
    await db.insert(auditLog).values(
      auditRecord({
        action: "work_day.clocked_in",
        newValue: { clockedInAt: "2026-12-01T07:00:00Z" },
      }),
    );

    expect(await db.$count(auditLog)).toBe(1);
  });

  it("R-4.8.7 accepts an overtime correction with a reason and without a week", async () => {
    await db.insert(auditLog).values(correctionByAdmin);

    expect(await db.$count(auditLog)).toBe(1);
  });

  it("numbers records in the order they were written, also within one transaction", async () => {
    await db.transaction(async (transaction) => {
      await transaction.insert(auditLog).values(auditRecord({ action: "time_entry.stopped" }));
      await transaction.insert(auditLog).values(auditRecord({ action: "break.started" }));
    });

    const records = await db
      .select({ id: auditLog.id, action: auditLog.action })
      .from(auditLog)
      .orderBy(asc(auditLog.id));
    expect(records).toEqual([
      { id: 1, action: "time_entry.stopped" },
      { id: 2, action: "break.started" },
    ]);
  });

  it("audit_log_action_valid rejects an action that is not in the list", async () => {
    await expectViolation(
      db.execute(sql`
        insert into audit_log (occurred_at, actor_id, action, entity_id, subject_user_id, iso_year, iso_week)
        values (${utc("2026-12-01T07:00Z")}, ${EMPLOYEE_ID}, 'work_day.exploded', ${ENTITY_ID}, ${EMPLOYEE_ID}, 2026, 49)
      `),
      "audit_log_action_valid",
    );
  });

  it.each(ACTIONS_REQUIRING_REASON)(
    "R-4.4.9 R-4.8.11 audit_log_reason_required rejects %s without a reason",
    async (action) => {
      await expectViolation(
        db.insert(auditLog).values(auditRecord({ action, reason: null })),
        "audit_log_reason_required",
      );
    },
  );

  it.each(ACTIONS_REQUIRING_REASON)(
    "R-4.4.9 R-4.8.11 audit_log_reason_required rejects %s with a blank reason",
    async (action) => {
      await expectViolation(
        db.insert(auditLog).values(auditRecord({ action, reason: "  " })),
        "audit_log_reason_required",
      );
    },
  );

  it.each(ACTIONS_WITHOUT_REASON)(
    "audit_log_reason_required accepts %s without a reason",
    async (action) => {
      await db.insert(auditLog).values(auditRecord({ action, reason: null }));

      expect(await db.$count(auditLog)).toBe(1);
    },
  );

  it.each([
    { isoYear: 2026, isoWeek: null },
    { isoYear: null, isoWeek: 49 },
  ])(
    "audit_log_week_pair rejects iso_year $isoYear with iso_week $isoWeek",
    async ({ isoYear, isoWeek }) => {
      await expectViolation(
        db
          .insert(auditLog)
          .values(auditRecord({ action: "work_day.clocked_in", isoYear, isoWeek })),
        "audit_log_week_pair",
      );
    },
  );

  it("audit_log_actor_id_users_id_fk keeps the actor of a record from being deleted", async () => {
    await db.insert(auditLog).values(correctionByAdmin);

    await expectViolation(
      db.delete(users).where(eq(users.id, ADMIN_ID)),
      "audit_log_actor_id_users_id_fk",
    );
  });

  it("audit_log_subject_user_id_users_id_fk keeps the subject of a record from being deleted", async () => {
    await db.insert(auditLog).values(correctionByAdmin);

    await expectViolation(
      db.delete(users).where(eq(users.id, EMPLOYEE_ID)),
      "audit_log_subject_user_id_users_id_fk",
    );
  });
});
