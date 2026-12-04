import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { projectMembers, projects, users, workModels } from "../../src/db/schema";
import { expectViolation, resetDatabase } from "../support/database";
import { createEmployee, createManager, createProject } from "../support/fixtures";

const db = createDatabase(loadTestDatabaseUrl());

beforeEach(async () => {
  await resetDatabase(db);
});

afterAll(async () => {
  await db.$client.end();
});

describe("users", () => {
  it("O-1 accepts an employee with a manager, and a manager and an admin without one", async () => {
    const manager = await createManager(db);

    await db.insert(users).values([
      { name: "Employee", role: "employee", managerId: manager.id },
      { name: "Admin", role: "admin" },
    ]);

    expect(await db.$count(users)).toBe(3);
  });

  it("users_role_valid rejects a role that is not in the list", async () => {
    await expectViolation(
      db.execute(sql`insert into users (name, role) values ('Someone', 'owner')`),
      "users_role_valid",
    );
  });

  it("O-1 users_manager_only_for_employees rejects an employee without a manager", async () => {
    await expectViolation(
      db.insert(users).values({ name: "Employee", role: "employee" }),
      "users_manager_only_for_employees",
    );
  });

  it.each(["manager", "admin"] as const)(
    "O-2 users_manager_only_for_employees rejects a %s with a manager",
    async (role) => {
      const manager = await createManager(db);

      await expectViolation(
        db.insert(users).values({ name: "Someone", role, managerId: manager.id }),
        "users_manager_only_for_employees",
      );
    },
  );

  it("users_not_own_manager rejects an employee who is their own manager", async () => {
    const id = randomUUID();

    await expectViolation(
      db.insert(users).values({ id, name: "Employee", role: "employee", managerId: id }),
      "users_not_own_manager",
    );
  });

  it("users_manager_id_users_id_fk keeps a manager who still has employees from being deleted", async () => {
    const manager = await createManager(db);
    await db.insert(users).values({ name: "Employee", role: "employee", managerId: manager.id });

    await expectViolation(
      db.delete(users).where(eq(users.id, manager.id)),
      "users_manager_id_users_id_fk",
    );
  });
});

describe("projects", () => {
  it("projects_name_unique rejects a second project with the same name", async () => {
    await db.insert(projects).values({ name: "Harbour Bridge" });

    await expectViolation(
      db.insert(projects).values({ name: "Harbour Bridge" }),
      "projects_name_unique",
    );
  });
});

describe("project_members", () => {
  it("project_members_pkey makes a user a member of a project only once", async () => {
    const employee = await createEmployee(db);
    const project = await createProject(db, { name: "Harbour Bridge" });
    const membership = { projectId: project.id, userId: employee.id };
    await db.insert(projectMembers).values(membership);

    await expectViolation(db.insert(projectMembers).values(membership), "project_members_pkey");
  });

  it("project_members_project_id_projects_id_fk keeps a project with members from being deleted", async () => {
    const employee = await createEmployee(db);
    const project = await createProject(db, { name: "Harbour Bridge" });
    await db.insert(projectMembers).values({ projectId: project.id, userId: employee.id });

    await expectViolation(
      db.delete(projects).where(eq(projects.id, project.id)),
      "project_members_project_id_projects_id_fk",
    );
  });

  it("project_members_user_id_users_id_fk keeps a project member from being deleted", async () => {
    const employee = await createEmployee(db);
    const project = await createProject(db, { name: "Harbour Bridge" });
    await db.insert(projectMembers).values({ projectId: project.id, userId: employee.id });

    await expectViolation(
      db.delete(users).where(eq(users.id, employee.id)),
      "project_members_user_id_users_id_fk",
    );
  });
});

describe("work_models", () => {
  function insertWorkModel(
    userId: string,
    values: { validFrom?: string; weeklyMinutes?: number; workingWeekdays?: string },
  ): PromiseLike<unknown> {
    const {
      validFrom = "2026-01-01",
      weeklyMinutes = 2400,
      workingWeekdays = "{1,2,3,4,5}",
    } = values;
    return db.execute(sql`
      insert into work_models (user_id, valid_from, weekly_minutes, working_weekdays)
      values (${userId}, ${validFrom}, ${weeklyMinutes}, ${workingWeekdays}::smallint[])
    `);
  }

  it("R-4.5.7 accepts 40 h Monday to Friday and 20 h Monday to Wednesday", async () => {
    const employee = await createEmployee(db);

    await db.insert(workModels).values([
      {
        userId: employee.id,
        validFrom: "2026-01-01",
        weeklyMinutes: 2400,
        workingWeekdays: [1, 2, 3, 4, 5],
      },
      {
        userId: employee.id,
        validFrom: "2026-07-01",
        weeklyMinutes: 1200,
        workingWeekdays: [1, 2, 3],
      },
    ]);

    expect(await db.$count(workModels)).toBe(2);
  });

  it("work_models_user_id_users_id_fk keeps a user with a work model from being deleted", async () => {
    const employee = await createEmployee(db);
    await insertWorkModel(employee.id, {});

    await expectViolation(
      db.delete(users).where(eq(users.id, employee.id)),
      "work_models_user_id_users_id_fk",
    );
  });

  it("R-4.5.8 work_models_one_per_start_date rejects a second model with the same valid-from date", async () => {
    const employee = await createEmployee(db);
    await insertWorkModel(employee.id, { validFrom: "2026-01-01" });

    await expectViolation(
      insertWorkModel(employee.id, { validFrom: "2026-01-01" }),
      "work_models_one_per_start_date",
    );
  });

  it.each([1, 10080])(
    "work_models_weekly_minutes_range accepts %i weekly minutes",
    async (weeklyMinutes) => {
      const employee = await createEmployee(db);

      await insertWorkModel(employee.id, { weeklyMinutes });

      expect(await db.$count(workModels)).toBe(1);
    },
  );

  it.each([0, -60, 10081])(
    "work_models_weekly_minutes_range rejects %i weekly minutes",
    async (weeklyMinutes) => {
      const employee = await createEmployee(db);

      await expectViolation(
        insertWorkModel(employee.id, { weeklyMinutes }),
        "work_models_weekly_minutes_range",
      );
    },
  );

  it.each(["{1,2,3,4,5,6,7}", "{1,2,3,4,4}"])(
    "work_models_weekdays_valid accepts the weekdays %s (duplicates are left to Zod)",
    async (workingWeekdays) => {
      const employee = await createEmployee(db);

      await insertWorkModel(employee.id, { workingWeekdays });

      expect(await db.$count(workModels)).toBe(1);
    },
  );

  it.each([
    { workingWeekdays: "{{1,2},{3,4}}", problem: "a two-dimensional array" },
    { workingWeekdays: "{1,8}", problem: "a weekday above 7" },
    { workingWeekdays: "{0,1}", problem: "a weekday below 1" },
    { workingWeekdays: "{1,NULL}", problem: "a NULL weekday" },
    { workingWeekdays: "{}", problem: "no weekdays" },
    { workingWeekdays: "{1,2,3,4,5,6,7,1}", problem: "more than seven weekdays" },
  ])(
    "work_models_weekdays_valid rejects $problem: $workingWeekdays",
    async ({ workingWeekdays }) => {
      const employee = await createEmployee(db);

      await expectViolation(
        insertWorkModel(employee.id, { workingWeekdays }),
        "work_models_weekdays_valid",
      );
    },
  );
});
