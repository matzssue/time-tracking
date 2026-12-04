import type { Today } from "@time-tracking/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  BREAK_END,
  BREAK_START,
  CLOCK_IN,
  EMPTY_TODAY,
  errorCodeOf,
  rowCounts,
  sessionOf,
  TIMER_START,
  TODAY,
  type Session,
} from "./helpers";

const { app, db, clock } = await createTestApp();

let team: Awaited<ReturnType<typeof createTeam>>;
let asAnna: Session;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  asAnna = await sessionOf(app, team.anna.id);
  clock.set("2026-12-01T08:00+01:00");
});

afterAll(async () => {
  await app.close();
});

async function netMinutesNow(): Promise<number> {
  return (await asAnna.get(TODAY)).json<Today>().netMinutes;
}

describe("GET /api/today", () => {
  it("R-5.23 returns the open work day and the running timer with their start times", async () => {
    const workDay = (await asAnna.post(CLOCK_IN)).json<Today>().workDay;
    clock.set("2026-12-01T08:15+01:00");
    const runningEntry = (await asAnna.post(TIMER_START, { category: "general" })).json<Today>()
      .runningEntry;
    clock.set("2026-12-01T10:00+01:00");

    const response = await asAnna.get(TODAY);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>()).toEqual({
      workDay,
      runningEntry,
      runningBreak: null,
      netMinutes: 120,
    });
  });

  it("R-4.3.7 counts clock-in to now minus a break inside", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00+01:00");
    await asAnna.post(BREAK_START);
    clock.set("2026-12-01T12:30+01:00");
    await asAnna.post(BREAK_END);
    clock.set("2026-12-01T16:00+01:00");

    expect(await netMinutesNow()).toBe(8 * 60 - 30);
  });

  it("R-4.3.5 R-4.3.6 deducts no break that was not recorded, even after 10 hours", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T18:00+01:00");

    expect(await netMinutesNow()).toBe(10 * 60);
  });

  it("O-8 shows a night shift that started yesterday as the open work day", async () => {
    clock.set("2026-11-01T22:00+01:00");
    const workDay = (await asAnna.post(CLOCK_IN)).json<Today>().workDay;
    clock.set("2026-11-02T01:00+01:00");

    const today = (await asAnna.get(TODAY)).json<Today>();

    expect(today).toMatchObject({ workDay, netMinutes: 3 * 60 });
  });

  it("R-4.7.2 shows only the caller's own day", async () => {
    const asPiotr = await sessionOf(app, team.piotr.id);
    await asPiotr.post(CLOCK_IN);
    await asPiotr.post(TIMER_START, { category: "general" });

    const response = await asAnna.get(TODAY);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>()).toEqual(EMPTY_TODAY);
  });

  it.each([
    { id: "R-4.7.1", actor: "nobody", status: 401, code: "UNAUTHENTICATED" },
    { id: "O-14", actor: "admin", status: 403, code: "FORBIDDEN" },
  ])("$id $actor gets $status $code on GET /api/today", async ({ actor, status, code }) => {
    const headers = actor === "admin" ? { cookie: await login(app, team.ola.id) } : {};

    const response = await app.inject({ method: "GET", url: TODAY, headers });

    expect(response.statusCode).toBe(status);
    expect(errorCodeOf(response)).toBe(code);
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });
});
