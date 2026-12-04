import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "../src/db/schema";
import { createTestApp, login } from "./support/app";
import { resetApiTest } from "./support/database";
import { createTeam } from "./support/fixtures";

const { app, db, clock } = await createTestApp();

beforeEach(async () => {
  await resetApiTest({ db, clock });
});

afterAll(async () => {
  await app.close();
});

function getMe(cookie?: string): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "GET",
    url: "/api/me",
    headers: cookie === undefined ? {} : { cookie },
  });
}

describe("GET /api/auth/users", () => {
  it("lists every user for the dev login without a session, ordered by name", async () => {
    const { ola, maria, anna, tomasz, piotr } = await createTeam(db);

    const response = await app.inject({ method: "GET", url: "/api/auth/users" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { id: anna.id, name: "Anna", role: "employee" },
      { id: maria.id, name: "Maria", role: "manager" },
      { id: ola.id, name: "Ola", role: "admin" },
      { id: piotr.id, name: "Piotr", role: "employee" },
      { id: tomasz.id, name: "Tomasz", role: "manager" },
    ]);
  });
});

describe("POST /api/auth/login", () => {
  it("answers 204 and sets a signed, httpOnly, lax session cookie that lasts 7 days", async () => {
    const { anna } = await createTeam(db);

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      body: { userId: anna.id },
    });

    expect(response.statusCode).toBe(204);
    expect(response.cookies).toEqual([
      expect.objectContaining({
        name: "session",
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
        maxAge: 604800,
      }),
    ]);
    const [sessionCookie] = response.cookies;
    expect(sessionCookie?.value).not.toBe(anna.id);
    expect(sessionCookie?.value.startsWith(`${anna.id}.`)).toBe(true);
  });

  it("answers 404 for a user that does not exist and sets no cookie", async () => {
    await createTeam(db);

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      body: { userId: randomUUID() },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(response.cookies).toEqual([]);
  });

  it("answers 400 for a user id that is not a UUID", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      body: { userId: "anna" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "VALIDATION_FAILED" } });
  });
});

describe("GET /api/me", () => {
  it("R-4.7.1 returns the user of the session", async () => {
    const { maria, anna } = await createTeam(db);
    const cookie = await login(app, anna.id);

    const response = await getMe(cookie);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id: anna.id,
      name: "Anna",
      role: "employee",
      managerId: maria.id,
    });
  });

  it("R-4.7.1 answers 401 without a session cookie", async () => {
    await createTeam(db);

    const response = await getMe();

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    });
  });

  it("R-4.7.1 answers 401 for a cookie whose user id was swapped for another user's", async () => {
    const { anna, ola } = await createTeam(db);
    const cookie = await login(app, anna.id);

    const response = await getMe(cookie.replace(anna.id, ola.id));

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
  });

  it("R-4.7.1 answers 401 for an unsigned cookie with a real user id", async () => {
    const { ola } = await createTeam(db);

    const response = await getMe(`session=${ola.id}`);

    expect(response.statusCode).toBe(401);
  });

  it("R-4.7.1 answers 401 when the user of the session no longer exists", async () => {
    const { anna } = await createTeam(db);
    const cookie = await login(app, anna.id);
    await db.delete(users).where(eq(users.id, anna.id));

    const response = await getMe(cookie);

    expect(response.statusCode).toBe(401);
  });
});

describe("POST /api/auth/logout", () => {
  it("answers 204 and clears the session cookie", async () => {
    const { anna } = await createTeam(db);
    const cookie = await login(app, anna.id);

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie },
    });

    expect(response.statusCode).toBe(204);
    expect(response.cookies).toEqual([
      expect.objectContaining({ name: "session", value: "", path: "/" }),
    ]);
    const [clearedCookie] = response.cookies;
    expect(clearedCookie?.expires?.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("R-4.7.1 answers 401 without a session", async () => {
    const response = await app.inject({ method: "POST", url: "/api/auth/logout" });

    expect(response.statusCode).toBe(401);
  });
});

describe("the session check", () => {
  it("answers 404, not 401, for an unknown route without a session", async () => {
    const response = await app.inject({ method: "GET", url: "/api/does-not-exist" });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});
