import type { Database } from "../../src/db/client";
import { projectMembers, projects, users, workDays, workModels } from "../../src/db/schema";
import { utc } from "./database";

type UserRow = typeof users.$inferSelect;
type NewUserRow = typeof users.$inferInsert;
type ProjectRow = typeof projects.$inferSelect;
type WorkDayRow = typeof workDays.$inferSelect;

export async function createUser(db: Database, values: NewUserRow): Promise<UserRow> {
  const [user] = await db.insert(users).values(values).returning();
  if (user === undefined) {
    throw new Error(`The user ${values.name} was not inserted.`);
  }
  return user;
}

export async function createManager(db: Database, name = "Manager"): Promise<UserRow> {
  return createUser(db, { name, role: "manager" });
}

export async function createEmployee(db: Database, name = "Employee"): Promise<UserRow> {
  const manager = await createManager(db, `Manager of ${name}`);
  return createUser(db, { name, role: "employee", managerId: manager.id });
}

export async function createTeam(db: Database): Promise<{
  ola: UserRow;
  maria: UserRow;
  anna: UserRow;
  tomasz: UserRow;
  piotr: UserRow;
}> {
  const ola = await createUser(db, { name: "Ola", role: "admin" });
  const maria = await createUser(db, { name: "Maria", role: "manager" });
  const tomasz = await createUser(db, { name: "Tomasz", role: "manager" });
  const anna = await createUser(db, { name: "Anna", role: "employee", managerId: maria.id });
  const piotr = await createUser(db, { name: "Piotr", role: "employee", managerId: tomasz.id });
  return { ola, maria, anna, tomasz, piotr };
}

export async function createProject(
  db: Database,
  { name, memberIds = [] }: { name: string; memberIds?: string[] },
): Promise<ProjectRow> {
  const [project] = await db.insert(projects).values({ name }).returning();
  if (project === undefined) {
    throw new Error(`The project ${name} was not inserted.`);
  }
  if (memberIds.length > 0) {
    await db
      .insert(projectMembers)
      .values(memberIds.map((userId) => ({ projectId: project.id, userId })));
  }
  return project;
}

export async function createWorkModel(
  db: Database,
  values: { userId: string; validFrom: string; weeklyMinutes: number; workingWeekdays: number[] },
): Promise<void> {
  const [workModel] = await db.insert(workModels).values(values).returning({ id: workModels.id });
  if (workModel === undefined) {
    throw new Error(`The work model of ${values.userId} was not inserted.`);
  }
}

export async function createWorkDay(
  db: Database,
  userId: string,
  clockedInAt: string,
  clockedOutAt: string | null,
): Promise<WorkDayRow> {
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
