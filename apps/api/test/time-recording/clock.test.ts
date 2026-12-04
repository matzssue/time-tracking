import type { Today } from "@time-tracking/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  auditActionsOf,
  auditOf,
  BREAK_START,
  breaksOf,
  CLOCK_IN,
  CLOCK_OUT,
  EMPTY_TODAY,
  entriesOf,
  errorCodeOf,
  lockWeek,
  rowCounts,
  sessionOf,
  TIMER_START,
  workDaysOf,
  type LockedStatus,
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

function lockAnnasWeek(status: LockedStatus, isoYear: number, isoWeek: number): Promise<void> {
  return lockWeek(db, { userId: team.anna.id, isoYear, isoWeek, status, deciderId: team.maria.id });
}

describe("POST /api/work-days/clock-in", () => {
  it("R-4.1.1 opens a work day at the current minute and logs work_day.clocked_in", async () => {
    const response = await asAnna.post(CLOCK_IN);

    expect(response.statusCode).toBe(200);
    const today = response.json<Today>();
    expect(today).toMatchObject({
      workDay: { clockedInAt: "2026-12-01T07:00:00.000Z", clockedOutAt: null },
      runningEntry: null,
      runningBreak: null,
      netMinutes: 0,
    });
    expect(await workDaysOf(db, team.anna.id)).toEqual([today.workDay]);
    expect(await auditOf(db, team.anna.id)).toEqual([
      {
        action: "work_day.clocked_in",
        entityId: today.workDay?.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        occurredAt: "2026-12-01T07:00:00.000Z",
      },
    ]);
  });

  it("R-4.1.3 returns 409 ALREADY_CLOCKED_IN while a work day is open", async () => {
    await asAnna.post(CLOCK_IN);
    clock.advanceMinutes(5);

    const response = await asAnna.post(CLOCK_IN);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("ALREADY_CLOCKED_IN");
    expect(await workDaysOf(db, team.anna.id)).toHaveLength(1);
  });

  it("R-4.1.4 R-4.1.5 lets exactly one of two simultaneous clock-ins through", async () => {
    const responses = await Promise.all([asAnna.post(CLOCK_IN), asAnna.post(CLOCK_IN)]);

    const statusCodes = responses.map((response) => response.statusCode);
    expect(statusCodes.sort((first, second) => first - second)).toEqual([200, 409]);
    expect(await workDaysOf(db, team.anna.id)).toHaveLength(1);
    expect(await auditActionsOf(db, team.anna.id)).toEqual(["work_day.clocked_in"]);
  });

  it("O-20 returns 409 WEEK_LOCKED when the week is rejected", async () => {
    await lockAnnasWeek("rejected", 2026, 49);

    const response = await asAnna.post(CLOCK_IN);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("WEEK_LOCKED");
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });

  it("O-20 R-4.10.4 checks the week of the Berlin date: Monday 00:30 is in the new week", async () => {
    await lockAnnasWeek("submitted", 2026, 50);
    clock.set("2026-12-07T00:30+01:00");

    const response = await asAnna.post(CLOCK_IN);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("WEEK_LOCKED");
  });
});

describe("POST /api/work-days/clock-out", () => {
  it("R-4.1.6 closes the work day, returns an empty day and logs work_day.clocked_out", async () => {
    const workDayId = (await asAnna.post(CLOCK_IN)).json<Today>().workDay?.id;
    clock.set("2026-12-01T16:30+01:00");

    const response = await asAnna.post(CLOCK_OUT);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>()).toEqual(EMPTY_TODAY);
    expect(await workDaysOf(db, team.anna.id)).toEqual([
      {
        id: workDayId,
        clockedInAt: "2026-12-01T07:00:00.000Z",
        clockedOutAt: "2026-12-01T15:30:00.000Z",
      },
    ]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toEqual({
      action: "work_day.clocked_out",
      entityId: workDayId,
      actorId: team.anna.id,
      subjectUserId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      occurredAt: "2026-12-01T15:30:00.000Z",
    });
  });

  it("R-4.1.7 O-6 ends the running timer at the clock-out minute, seconds dropped", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T09:00:30+01:00");
    await asAnna.post(TIMER_START, { category: "general" });
    clock.set("2026-12-01T16:00:45+01:00");

    const response = await asAnna.post(CLOCK_OUT);

    expect(response.statusCode).toBe(200);
    expect(await entriesOf(db, team.anna.id)).toMatchObject([
      { startedAt: "2026-12-01T08:00:00.000Z", endedAt: "2026-12-01T15:00:00.000Z" },
    ]);
    expect(await workDaysOf(db, team.anna.id)).toMatchObject([
      { clockedOutAt: "2026-12-01T15:00:00.000Z" },
    ]);
    expect(await auditActionsOf(db, team.anna.id)).toEqual([
      "work_day.clocked_in",
      "time_entry.started",
      "time_entry.stopped",
      "work_day.clocked_out",
    ]);
  });

  it("R-4.1.8 ends the running break at the clock-out instant", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T12:00+01:00");
    await asAnna.post(BREAK_START);
    clock.set("2026-12-01T12:30+01:00");

    const response = await asAnna.post(CLOCK_OUT);

    expect(response.statusCode).toBe(200);
    expect(await breaksOf(db, team.anna.id)).toMatchObject([
      { startedAt: "2026-12-01T11:00:00.000Z", endedAt: "2026-12-01T11:30:00.000Z" },
    ]);
    expect(await auditActionsOf(db, team.anna.id)).toEqual([
      "work_day.clocked_in",
      "break.started",
      "break.ended",
      "work_day.clocked_out",
    ]);
  });

  it("O-6 discards a work day clocked out in the minute it started", async () => {
    clock.set("2026-12-01T08:00:10+01:00");
    const workDayId = (await asAnna.post(CLOCK_IN)).json<Today>().workDay?.id;
    clock.set("2026-12-01T08:00:50+01:00");

    const response = await asAnna.post(CLOCK_OUT);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>()).toEqual(EMPTY_TODAY);
    expect(await workDaysOf(db, team.anna.id)).toEqual([]);
    expect(await auditOf(db, team.anna.id)).toMatchObject([
      { action: "work_day.clocked_in", entityId: workDayId },
      { action: "work_day.discarded", entityId: workDayId },
    ]);
  });

  it("O-6 discards a same-minute timer before its same-minute work day", async () => {
    clock.set("2026-12-01T08:00:10+01:00");
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T08:00:20+01:00");
    await asAnna.post(TIMER_START, { category: "general" });
    clock.set("2026-12-01T08:00:50+01:00");

    const response = await asAnna.post(CLOCK_OUT);

    expect(response.statusCode).toBe(200);
    expect(await workDaysOf(db, team.anna.id)).toEqual([]);
    expect(await entriesOf(db, team.anna.id)).toEqual([]);
    expect(await auditActionsOf(db, team.anna.id)).toEqual([
      "work_day.clocked_in",
      "time_entry.started",
      "time_entry.discarded",
      "work_day.discarded",
    ]);
  });

  it("O-8 closes a night shift on Monday and keeps it in Sunday's week", async () => {
    await lockAnnasWeek("submitted", 2026, 45);
    clock.set("2026-11-01T22:00+01:00");
    await asAnna.post(CLOCK_IN);
    clock.set("2026-11-02T06:00+01:00");

    const response = await asAnna.post(CLOCK_OUT);

    expect(response.statusCode).toBe(200);
    expect(await workDaysOf(db, team.anna.id)).toMatchObject([
      { clockedInAt: "2026-11-01T21:00:00.000Z", clockedOutAt: "2026-11-02T05:00:00.000Z" },
    ]);
    expect(await auditOf(db, team.anna.id)).toMatchObject([
      { action: "work_day.clocked_in", isoYear: 2026, isoWeek: 44 },
      { action: "work_day.clocked_out", isoYear: 2026, isoWeek: 44 },
    ]);
  });
});

describe("clock-in and clock-out authorization", () => {
  it.each([
    { id: "R-4.7.1", actor: "nobody", url: CLOCK_OUT, status: 401, code: "UNAUTHENTICATED" },
    { id: "O-14", actor: "admin", url: CLOCK_IN, status: 403, code: "FORBIDDEN" },
  ])("$id $actor gets $status $code on POST $url", async ({ actor, url, status, code }) => {
    const headers = actor === "admin" ? { cookie: await login(app, team.ola.id) } : {};

    const response = await app.inject({ method: "POST", url, headers });

    expect(response.statusCode).toBe(status);
    expect(errorCodeOf(response)).toBe(code);
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });
});
