import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "./support/app";
import { resetApiTest } from "./support/database";
import { createProject, createTeam } from "./support/fixtures";

const { app, db, clock } = await createTestApp();

beforeEach(async () => {
  await resetApiTest({ db, clock });
});

afterAll(async () => {
  await app.close();
});

async function getProjects(userId: string): Promise<LightMyRequestResponse> {
  const cookie = await login(app, userId);
  return app.inject({ method: "GET", url: "/api/projects", headers: { cookie } });
}

describe("GET /api/projects", () => {
  it("R-4.2.3 returns only the projects the employee is a member of, ordered by name", async () => {
    const { anna, piotr } = await createTeam(db);
    const school = await createProject(db, { name: "School Gym", memberIds: [anna.id] });
    const bridge = await createProject(db, {
      name: "Harbour Bridge",
      memberIds: [anna.id, piotr.id],
    });
    await createProject(db, { name: "Airport Hangar", memberIds: [piotr.id] });
    await createProject(db, { name: "City Library", memberIds: [] });

    const response = await getProjects(anna.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: bridge.id, name: "Harbour Bridge" },
      { id: school.id, name: "School Gym" },
    ]);
  });

  it("R-3.3 returns the projects a manager is a member of", async () => {
    const { maria, anna } = await createTeam(db);
    const bridge = await createProject(db, { name: "Harbour Bridge", memberIds: [maria.id] });
    await createProject(db, { name: "School Gym", memberIds: [anna.id] });

    const response = await getProjects(maria.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([{ id: bridge.id, name: "Harbour Bridge" }]);
  });

  it("returns an empty list for a user without projects", async () => {
    const { anna } = await createTeam(db);
    await createProject(db, { name: "Harbour Bridge", memberIds: [] });

    const response = await getProjects(anna.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it("O-14 answers 403 for an admin, who does not record time", async () => {
    const { ola } = await createTeam(db);
    await createProject(db, { name: "Harbour Bridge", memberIds: [ola.id] });

    const response = await getProjects(ola.id);

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("R-4.7.1 answers 401 without a session", async () => {
    const response = await app.inject({ method: "GET", url: "/api/projects" });

    expect(response.statusCode).toBe(401);
  });
});
