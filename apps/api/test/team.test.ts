import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "./support/app";
import { resetApiTest } from "./support/database";
import { createTeam, createUser } from "./support/fixtures";

const { app, db, clock } = await createTestApp();

beforeEach(async () => {
  await resetApiTest({ db, clock });
});

afterAll(async () => {
  await app.close();
});

async function getTeam(userId: string): Promise<LightMyRequestResponse> {
  const cookie = await login(app, userId);
  return app.inject({ method: "GET", url: "/api/team", headers: { cookie } });
}

describe("GET /api/team", () => {
  it("R-3.4 R-4.7.3 returns a manager's own team only, ordered by name", async () => {
    const { maria, anna } = await createTeam(db);
    const bartek = await createUser(db, { name: "Bartek", role: "employee", managerId: maria.id });

    const response = await getTeam(maria.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: anna.id, name: "Anna", role: "employee", managerId: maria.id },
      { id: bartek.id, name: "Bartek", role: "employee", managerId: maria.id },
    ]);
  });

  it("R-3.6 R-4.7.4 returns every employee and manager to an admin, without admins", async () => {
    const { ola, maria, anna, tomasz, piotr } = await createTeam(db);
    await createUser(db, { name: "Zofia", role: "admin" });

    const response = await getTeam(ola.id);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: anna.id, name: "Anna", role: "employee", managerId: maria.id },
      { id: maria.id, name: "Maria", role: "manager", managerId: null },
      { id: piotr.id, name: "Piotr", role: "employee", managerId: tomasz.id },
      { id: tomasz.id, name: "Tomasz", role: "manager", managerId: null },
    ]);
  });

  it("R-4.7.2 answers 403 for an employee, who has no team", async () => {
    const { anna } = await createTeam(db);

    const response = await getTeam(anna.id);

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("R-4.7.1 answers 401 without a session", async () => {
    const response = await app.inject({ method: "GET", url: "/api/team" });

    expect(response.statusCode).toBe(401);
  });
});
