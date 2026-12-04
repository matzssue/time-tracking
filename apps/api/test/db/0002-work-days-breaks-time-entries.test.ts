import { eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { breaks, projects, timeEntries, users, workDays } from "../../src/db/schema";
import {
  createEmployee,
  createProject,
  createWorkDay,
  emptyAllTables,
  expectViolation,
  utc,
} from "./helpers";

const db = createDatabase(loadTestDatabaseUrl());

beforeEach(async () => {
  await emptyAllTables(db);
});

afterAll(async () => {
  await db.$client.end();
});

async function countConnectionsWaitingForALock(): Promise<number> {
  const result = await db.execute<{ waiting: number }>(sql`
    select count(*)::int as waiting from pg_stat_activity
    where datname = current_database() and wait_event_type = 'Lock'
  `);
  return result.rows[0]?.waiting ?? 0;
}

describe("work_days", () => {
  it("R-4.1.1 R-4.1.6 accepts a closed and then an open work day of one user", async () => {
    const employee = await createEmployee(db);

    await createWorkDay(db, employee.id, "2026-12-01T07:00Z", "2026-12-01T15:00Z");
    await createWorkDay(db, employee.id, "2026-12-02T07:00Z", null);

    expect(await db.$count(workDays)).toBe(2);
  });

  it("R-4.1.5 work_days_one_open_per_user rejects a second open work day", async () => {
    const employee = await createEmployee(db);
    await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(workDays).values({ userId: employee.id, clockedInAt: utc("2026-12-01T08:00Z") }),
      "work_days_one_open_per_user",
    );
  });

  it("R-4.1.2 lets two different users each have an open work day", async () => {
    const first = await createEmployee(db, "First");
    const second = await createEmployee(db, "Second");

    await createWorkDay(db, first.id, "2026-12-01T07:00Z", null);
    await createWorkDay(db, second.id, "2026-12-01T07:00Z", null);

    expect(await db.$count(workDays)).toBe(2);
  });

  it.each([
    { clockedOutAt: "2026-12-01T07:00Z", problem: "at the clock-in" },
    { clockedOutAt: "2026-12-01T06:00Z", problem: "before the clock-in" },
  ])("work_days_out_after_in rejects a clock-out $problem", async ({ clockedOutAt }) => {
    const employee = await createEmployee(db);

    await expectViolation(
      db.insert(workDays).values({
        userId: employee.id,
        clockedInAt: utc("2026-12-01T07:00Z"),
        clockedOutAt: utc(clockedOutAt),
      }),
      "work_days_out_after_in",
    );
  });

  it.each([
    { clockedInAt: "2026-12-01T07:00:30Z", clockedOutAt: null },
    { clockedInAt: "2026-12-01T07:00Z", clockedOutAt: "2026-12-01T15:00:01Z" },
    { clockedInAt: "2026-12-01T07:00:00.5Z", clockedOutAt: "2026-12-01T15:00Z" },
  ])(
    "O-6 work_days_whole_minutes rejects $clockedInAt to $clockedOutAt",
    async ({ clockedInAt, clockedOutAt }) => {
      const employee = await createEmployee(db);

      await expectViolation(
        db.insert(workDays).values({
          userId: employee.id,
          clockedInAt: utc(clockedInAt),
          clockedOutAt: clockedOutAt === null ? null : utc(clockedOutAt),
        }),
        "work_days_whole_minutes",
      );
    },
  );

  it("R-4.1.4 R-4.1.5 makes a parallel second open work day wait for the first one and then rejects it, without any lock", async () => {
    const employee = await createEmployee(db);
    const firstConnection = await db.$client.connect();
    const secondConnection = await db.$client.connect();
    const first = drizzle({ client: firstConnection, casing: "snake_case" });
    const second = drizzle({ client: secondConnection, casing: "snake_case" });

    try {
      await firstConnection.query("begin");
      await first
        .insert(workDays)
        .values({ userId: employee.id, clockedInAt: utc("2026-12-01T07:00Z") });

      const secondInsert = expectViolation(
        second
          .insert(workDays)
          .values({ userId: employee.id, clockedInAt: utc("2026-12-01T07:01Z") }),
        "work_days_one_open_per_user",
      );
      await expect.poll(countConnectionsWaitingForALock).toBe(1);

      await firstConnection.query("commit");
      await secondInsert;
    } finally {
      // Ends the transaction if the test failed before the commit. After a commit it does nothing.
      await firstConnection.query("rollback");
      firstConnection.release();
      secondConnection.release();
    }

    expect(await db.$count(workDays, isNull(workDays.clockedOutAt))).toBe(1);
  });

  it("work_days_user_id_users_id_fk keeps a user with a work day from being deleted", async () => {
    const employee = await createEmployee(db);
    await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.delete(users).where(eq(users.id, employee.id)),
      "work_days_user_id_users_id_fk",
    );
  });
});

describe("breaks", () => {
  it("R-4.3.1 R-4.3.2 accepts an ended and then a running break inside a work day", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await db.insert(breaks).values([
      {
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T09:00Z"),
        endedAt: utc("2026-12-01T09:15Z"),
      },
      { userId: employee.id, workDayId: workDay.id, startedAt: utc("2026-12-01T12:00Z") },
    ]);

    expect(await db.$count(breaks)).toBe(2);
  });

  it("breaks_work_day_fk rejects a break of one user on a work day of another user", async () => {
    const owner = await createEmployee(db, "Owner");
    const someoneElse = await createEmployee(db, "Someone else");
    const workDay = await createWorkDay(db, owner.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(breaks).values({
        userId: someoneElse.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T12:00Z"),
      }),
      "breaks_work_day_fk",
    );
  });

  it("O-26 breaks_work_day_fk keeps a work day with a break from being deleted", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db
      .insert(breaks)
      .values({ userId: employee.id, workDayId: workDay.id, startedAt: utc("2026-12-01T12:00Z") });

    await expectViolation(
      db.delete(workDays).where(eq(workDays.id, workDay.id)),
      "breaks_work_day_fk",
    );
  });

  it("breaks_one_running_per_user rejects a second running break", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db
      .insert(breaks)
      .values({ userId: employee.id, workDayId: workDay.id, startedAt: utc("2026-12-01T12:00Z") });

    await expectViolation(
      db.insert(breaks).values({
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T13:00Z"),
      }),
      "breaks_one_running_per_user",
    );
  });

  it.each([
    { endedAt: "2026-12-01T12:00Z", problem: "at its start" },
    { endedAt: "2026-12-01T11:00Z", problem: "before its start" },
  ])("breaks_end_after_start rejects a break that ends $problem", async ({ endedAt }) => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(breaks).values({
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T12:00Z"),
        endedAt: utc(endedAt),
      }),
      "breaks_end_after_start",
    );
  });

  it.each([
    { startedAt: "2026-12-01T12:00:30Z", endedAt: null },
    { startedAt: "2026-12-01T12:00Z", endedAt: "2026-12-01T12:30:59Z" },
  ])("O-6 breaks_whole_minutes rejects $startedAt to $endedAt", async ({ startedAt, endedAt }) => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(breaks).values({
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc(startedAt),
        endedAt: endedAt === null ? null : utc(endedAt),
      }),
      "breaks_whole_minutes",
    );
  });
});

describe("time_entries", () => {
  it("R-4.2.1 R-4.2.8 R-4.2.9 accepts entries on a project, on General and on Meeting", async () => {
    const employee = await createEmployee(db);
    const project = await createProject(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await db.insert(timeEntries).values([
      {
        userId: employee.id,
        workDayId: workDay.id,
        projectId: project.id,
        startedAt: utc("2026-12-01T07:00Z"),
        endedAt: utc("2026-12-01T08:00Z"),
      },
      {
        userId: employee.id,
        workDayId: workDay.id,
        category: "general",
        startedAt: utc("2026-12-01T08:00Z"),
        endedAt: utc("2026-12-01T09:00Z"),
      },
      {
        userId: employee.id,
        workDayId: workDay.id,
        category: "meeting",
        startedAt: utc("2026-12-01T09:00Z"),
      },
    ]);

    expect(await db.$count(timeEntries)).toBe(3);
  });

  it("time_entries_work_day_fk rejects an entry of one user on a work day of another user", async () => {
    const owner = await createEmployee(db, "Owner");
    const someoneElse = await createEmployee(db, "Someone else");
    const workDay = await createWorkDay(db, owner.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(timeEntries).values({
        userId: someoneElse.id,
        workDayId: workDay.id,
        category: "general",
        startedAt: utc("2026-12-01T08:00Z"),
      }),
      "time_entries_work_day_fk",
    );
  });

  it("O-26 time_entries_work_day_fk keeps a work day with an entry from being deleted", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db.insert(timeEntries).values({
      userId: employee.id,
      workDayId: workDay.id,
      category: "general",
      startedAt: utc("2026-12-01T08:00Z"),
    });

    await expectViolation(
      db.delete(workDays).where(eq(workDays.id, workDay.id)),
      "time_entries_work_day_fk",
    );
  });

  it("time_entries_project_id_projects_id_fk keeps a project with booked time from being deleted", async () => {
    const employee = await createEmployee(db);
    const project = await createProject(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db.insert(timeEntries).values({
      userId: employee.id,
      workDayId: workDay.id,
      projectId: project.id,
      startedAt: utc("2026-12-01T08:00Z"),
    });

    await expectViolation(
      db.delete(projects).where(eq(projects.id, project.id)),
      "time_entries_project_id_projects_id_fk",
    );
  });

  it("time_entries_category_valid rejects a category that is not in the list", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.execute(sql`
        insert into time_entries (user_id, work_day_id, category, started_at)
        values (${employee.id}, ${workDay.id}, 'lunch', ${utc("2026-12-01T08:00Z")})
      `),
      "time_entries_category_valid",
    );
  });

  it("time_entries_project_or_category rejects an entry with both a project and a category", async () => {
    const employee = await createEmployee(db);
    const project = await createProject(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(timeEntries).values({
        userId: employee.id,
        workDayId: workDay.id,
        projectId: project.id,
        category: "meeting",
        startedAt: utc("2026-12-01T08:00Z"),
      }),
      "time_entries_project_or_category",
    );
  });

  it("time_entries_project_or_category rejects an entry with neither a project nor a category", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(timeEntries).values({
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T08:00Z"),
      }),
      "time_entries_project_or_category",
    );
  });

  it("R-4.2.5 time_entries_one_running_per_user rejects a second running timer", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db.insert(timeEntries).values({
      userId: employee.id,
      workDayId: workDay.id,
      category: "general",
      startedAt: utc("2026-12-01T08:00Z"),
    });

    await expectViolation(
      db.insert(timeEntries).values({
        userId: employee.id,
        workDayId: workDay.id,
        category: "meeting",
        startedAt: utc("2026-12-01T09:00Z"),
      }),
      "time_entries_one_running_per_user",
    );
  });

  it.each([
    { endedAt: "2026-12-01T08:00Z", problem: "at its start" },
    { endedAt: "2026-12-01T07:30Z", problem: "before its start" },
  ])(
    "R-4.4.5 time_entries_end_after_start rejects an entry that ends $problem",
    async ({ endedAt }) => {
      const employee = await createEmployee(db);
      const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

      await expectViolation(
        db.insert(timeEntries).values({
          userId: employee.id,
          workDayId: workDay.id,
          category: "general",
          startedAt: utc("2026-12-01T08:00Z"),
          endedAt: utc(endedAt),
        }),
        "time_entries_end_after_start",
      );
    },
  );

  it.each([
    { startedAt: "2026-12-01T08:00:45Z", endedAt: null },
    { startedAt: "2026-12-01T08:00Z", endedAt: "2026-12-01T09:00:10Z" },
  ])(
    "O-6 time_entries_whole_minutes rejects $startedAt to $endedAt",
    async ({ startedAt, endedAt }) => {
      const employee = await createEmployee(db);
      const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

      await expectViolation(
        db.insert(timeEntries).values({
          userId: employee.id,
          workDayId: workDay.id,
          category: "general",
          startedAt: utc(startedAt),
          endedAt: endedAt === null ? null : utc(endedAt),
        }),
        "time_entries_whole_minutes",
      );
    },
  );
});
