import type { TimesheetStatus } from "@time-tracking/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { overtimeCorrections, timesheets, users } from "../../src/db/schema";
import { expectViolation, resetDatabase, utc } from "../support/database";

const db = createDatabase(loadTestDatabaseUrl());

const MANAGER_ID = "00000000-0000-4000-8000-000000000001";
const OWNER_ID = "00000000-0000-4000-8000-000000000002";
const ADMIN_ID = "00000000-0000-4000-8000-000000000003";

beforeEach(async () => {
  await resetDatabase(db);
  await db.insert(users).values([
    { id: MANAGER_ID, name: "Manager", role: "manager" },
    { id: OWNER_ID, name: "Owner", role: "employee", managerId: MANAGER_ID },
    { id: ADMIN_ID, name: "Admin", role: "admin" },
  ]);
});

afterAll(async () => {
  await db.$client.end();
});

type TimesheetFields = Omit<typeof timesheets.$inferInsert, "userId" | "isoYear" | "isoWeek">;

const submittedFields = { submittedAt: utc("2026-12-04T16:00Z") };
const decidedFields = {
  ...submittedFields,
  decidedBy: MANAGER_ID,
  decidedAt: utc("2026-12-07T09:00Z"),
};

const validFieldsByStatus = {
  open: { status: "open" },
  submitted: { status: "submitted", ...submittedFields },
  approved: { status: "approved", ...decidedFields, targetMinutes: 2400, actualMinutes: 2430 },
  rejected: { status: "rejected", ...decidedFields, rejectionComment: "Friday is missing." },
} satisfies Record<TimesheetStatus, TimesheetFields>;

function insertTimesheet(
  fields: TimesheetFields,
  isoYear = 2026,
  isoWeek = 49,
): PromiseLike<unknown> {
  return db.insert(timesheets).values({ userId: OWNER_ID, isoYear, isoWeek, ...fields });
}

describe("timesheets_fields_match_status", () => {
  it.each([
    { name: "open", fields: validFieldsByStatus.open },
    {
      name: "open keeping the last rejection comment (O-28)",
      fields: { ...validFieldsByStatus.open, rejectionComment: "Friday is missing." },
    },
    { name: "approved", fields: validFieldsByStatus.approved },
    {
      name: "approved with zero target and zero actual minutes",
      fields: { ...validFieldsByStatus.approved, targetMinutes: 0, actualMinutes: 0 },
    },
    { name: "rejected", fields: validFieldsByStatus.rejected },
  ])("R-4.5.10 to R-4.5.15 accepts a timesheet that is $name", async ({ fields }) => {
    await insertTimesheet(fields);

    expect(await db.$count(timesheets)).toBe(1);
  });

  it.each([
    {
      name: "open with target_minutes",
      fields: { ...validFieldsByStatus.open, targetMinutes: 2400 },
    },
    {
      name: "submitted without submitted_at",
      fields: { ...validFieldsByStatus.submitted, submittedAt: null },
    },
    {
      name: "submitted with a rejection comment (O-28)",
      fields: { ...validFieldsByStatus.submitted, rejectionComment: "Friday is missing." },
    },
    {
      name: "approved without decided_by",
      fields: { ...validFieldsByStatus.approved, decidedBy: null },
    },
    {
      name: "approved without target_minutes",
      fields: { ...validFieldsByStatus.approved, targetMinutes: null },
    },
    {
      name: "approved without actual_minutes",
      fields: { ...validFieldsByStatus.approved, actualMinutes: null },
    },
    {
      name: "rejected without a comment (R-4.5.14)",
      fields: { ...validFieldsByStatus.rejected, rejectionComment: null },
    },
    {
      name: "rejected with a blank comment",
      fields: { ...validFieldsByStatus.rejected, rejectionComment: "   " },
    },
  ])("R-4.5.10 to R-4.5.15 rejects a timesheet that is $name", async ({ fields }) => {
    await expectViolation(insertTimesheet(fields), "timesheets_fields_match_status");
  });
});

describe("timesheets", () => {
  it("R-4.5.1 timesheets_one_per_user_week rejects a second timesheet for the same ISO week", async () => {
    await insertTimesheet(validFieldsByStatus.submitted, 2026, 49);

    await expectViolation(
      insertTimesheet(validFieldsByStatus.open, 2026, 49),
      "timesheets_one_per_user_week",
    );
  });

  it("R-4.5.1 accepts week 1 of two different ISO years for the same user", async () => {
    await insertTimesheet(validFieldsByStatus.submitted, 2026, 1);
    await insertTimesheet(validFieldsByStatus.submitted, 2027, 1);

    expect(await db.$count(timesheets)).toBe(2);
  });

  it("timesheets_iso_week_range accepts week 53", async () => {
    await insertTimesheet(validFieldsByStatus.submitted, 2026, 53);

    expect(await db.$count(timesheets)).toBe(1);
  });

  it("timesheets_iso_week_range rejects week 54", async () => {
    await expectViolation(
      insertTimesheet(validFieldsByStatus.submitted, 2026, 54),
      "timesheets_iso_week_range",
    );
  });

  it("timesheets_fields_match_status rejects a status that is not in the list, because no branch matches it", async () => {
    await expectViolation(
      db.execute(sql`
        insert into timesheets (user_id, iso_year, iso_week, status)
        values (${OWNER_ID}, 2026, 49, 'draft')
      `),
      "timesheets_fields_match_status",
    );
  });

  it("R-4.7.5 timesheets_not_own_decision rejects an approval by the owner of the week", async () => {
    await expectViolation(
      insertTimesheet({ ...validFieldsByStatus.approved, decidedBy: OWNER_ID }),
      "timesheets_not_own_decision",
    );
  });
});

describe("overtime_corrections", () => {
  function insertCorrection(
    values: Partial<typeof overtimeCorrections.$inferInsert>,
  ): PromiseLike<unknown> {
    return db.insert(overtimeCorrections).values({
      userId: OWNER_ID,
      minutes: 90,
      reason: "Saturday shift agreed with the site manager.",
      bookedBy: ADMIN_ID,
      bookedAt: utc("2026-12-04T10:00Z"),
      ...values,
    });
  }

  it.each([90, -30])("R-4.6.4 accepts a correction of %i minutes", async (minutes) => {
    await insertCorrection({ minutes });

    expect(await db.$count(overtimeCorrections)).toBe(1);
  });

  it("overtime_corrections_not_zero rejects a correction of zero minutes", async () => {
    await expectViolation(insertCorrection({ minutes: 0 }), "overtime_corrections_not_zero");
  });

  it("R-4.6.5 overtime_corrections_reason_present rejects a blank reason", async () => {
    await expectViolation(
      insertCorrection({ reason: "   " }),
      "overtime_corrections_reason_present",
    );
  });

  it("overtime_corrections_not_own rejects a correction booked on one's own account", async () => {
    await expectViolation(
      insertCorrection({ userId: MANAGER_ID, bookedBy: MANAGER_ID }),
      "overtime_corrections_not_own",
    );
  });
});
