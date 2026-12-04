import type { Today } from "@time-tracking/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  auditActionsOf,
  auditOf,
  BREAK_END,
  BREAK_START,
  breaksOf,
  CLOCK_IN,
  entriesOf,
  errorCodeOf,
  lockWeek,
  rowCounts,
  sessionOf,
  TIMER_START,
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

describe("POST /api/breaks/start", () => {
  it("R-4.3.1 starts a break at the current minute and logs break.started", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00+01:00");

    const response = await asAnna.post(BREAK_START);

    expect(response.statusCode).toBe(200);
    const today = response.json<Today>();
    expect(today.runningBreak).toMatchObject({
      workDayId: today.workDay?.id,
      startedAt: "2026-12-01T11:00:00.000Z",
      endedAt: null,
    });
    expect(await breaksOf(db, team.anna.id)).toEqual([today.runningBreak]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toEqual({
      action: "break.started",
      entityId: today.runningBreak?.id,
      actorId: team.anna.id,
      subjectUserId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      occurredAt: "2026-12-01T11:00:00.000Z",
    });
  });

  it("R-4.3.3 stops the running timer at the break start", async () => {
    await asAnna.post(CLOCK_IN);
    await asAnna.post(TIMER_START, { category: "general" });
    clock.set("2026-12-01T12:00+01:00");

    const response = await asAnna.post(BREAK_START);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>().runningEntry).toBeNull();
    expect(await entriesOf(db, team.anna.id)).toMatchObject([
      { endedAt: "2026-12-01T11:00:00.000Z" },
    ]);
    expect((await auditActionsOf(db, team.anna.id)).slice(-2)).toEqual([
      "time_entry.stopped",
      "break.started",
    ]);
  });

  it("R-4.3.1 returns 409 BREAK_ALREADY_RUNNING while a break runs", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00+01:00");
    await asAnna.post(BREAK_START);
    clock.set("2026-12-01T12:10+01:00");

    const response = await asAnna.post(BREAK_START);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("BREAK_ALREADY_RUNNING");
    expect(await breaksOf(db, team.anna.id)).toHaveLength(1);
  });

  it("O-20 returns 409 WEEK_LOCKED when the week of the open work day is locked", async () => {
    await asAnna.post(CLOCK_IN);
    await lockWeek(db, {
      userId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      status: "submitted",
      deciderId: team.maria.id,
    });
    clock.set("2026-12-01T12:00+01:00");

    const response = await asAnna.post(BREAK_START);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("WEEK_LOCKED");
    expect(await breaksOf(db, team.anna.id)).toEqual([]);
  });
});

describe("POST /api/breaks/end", () => {
  it("R-4.3.2 ends the running break at the current minute and logs break.ended", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00+01:00");
    const breakId = (await asAnna.post(BREAK_START)).json<Today>().runningBreak?.id;
    clock.set("2026-12-01T12:30+01:00");

    const response = await asAnna.post(BREAK_END);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>().runningBreak).toBeNull();
    expect(await breaksOf(db, team.anna.id)).toMatchObject([
      { startedAt: "2026-12-01T11:00:00.000Z", endedAt: "2026-12-01T11:30:00.000Z" },
    ]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toEqual({
      action: "break.ended",
      entityId: breakId,
      actorId: team.anna.id,
      subjectUserId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      occurredAt: "2026-12-01T11:30:00.000Z",
    });
  });

  it("R-4.3.4 ending a break does not restart the timer", async () => {
    await asAnna.post(CLOCK_IN);
    await asAnna.post(TIMER_START, { category: "general" });
    clock.set("2026-12-01T12:00+01:00");
    await asAnna.post(BREAK_START);
    clock.set("2026-12-01T12:30+01:00");

    const response = await asAnna.post(BREAK_END);

    expect(response.json<Today>().runningEntry).toBeNull();
    expect(await entriesOf(db, team.anna.id)).toMatchObject([
      { startedAt: "2026-12-01T07:00:00.000Z", endedAt: "2026-12-01T11:00:00.000Z" },
    ]);
  });

  it("O-6 discards a break ended in the minute it started", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00:10+01:00");
    const breakId = (await asAnna.post(BREAK_START)).json<Today>().runningBreak?.id;
    clock.set("2026-12-01T12:00:50+01:00");

    const response = await asAnna.post(BREAK_END);

    expect(response.statusCode).toBe(200);
    expect(await breaksOf(db, team.anna.id)).toEqual([]);
    expect((await auditOf(db, team.anna.id)).slice(1)).toMatchObject([
      { action: "break.started", entityId: breakId },
      { action: "break.discarded", entityId: breakId },
    ]);
  });

  it("O-17 starting a timer during a break ends the break at the same instant", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00+01:00");
    await asAnna.post(BREAK_START);
    clock.set("2026-12-01T12:30+01:00");

    const response = await asAnna.post(TIMER_START, { category: "general" });

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>()).toMatchObject({
      runningBreak: null,
      runningEntry: { startedAt: "2026-12-01T11:30:00.000Z" },
    });
    expect(await breaksOf(db, team.anna.id)).toMatchObject([
      { endedAt: "2026-12-01T11:30:00.000Z" },
    ]);
    expect((await auditActionsOf(db, team.anna.id)).slice(-2)).toEqual([
      "break.ended",
      "time_entry.started",
    ]);
  });
});

describe("break authorization", () => {
  it.each([
    { id: "R-4.7.1", actor: "nobody", url: BREAK_END, status: 401, code: "UNAUTHENTICATED" },
    { id: "O-14", actor: "admin", url: BREAK_START, status: 403, code: "FORBIDDEN" },
  ])("$id $actor gets $status $code on POST $url", async ({ actor, url, status, code }) => {
    const headers = actor === "admin" ? { cookie: await login(app, team.ola.id) } : {};

    const response = await app.inject({ method: "POST", url, headers });

    expect(response.statusCode).toBe(status);
    expect(errorCodeOf(response)).toBe(code);
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });
});
