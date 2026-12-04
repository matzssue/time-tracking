import type { Today } from "@time-tracking/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createProject, createTeam } from "../support/fixtures";
import {
  auditActionsOf,
  auditOf,
  CLOCK_IN,
  entriesOf,
  errorCodeOf,
  lockWeek,
  rowCounts,
  sessionOf,
  TIMER_START,
  TIMER_STOP,
  type Session,
} from "./helpers";

const { app, db, clock } = await createTestApp();

let team: Awaited<ReturnType<typeof createTeam>>;
let annasProject: Awaited<ReturnType<typeof createProject>>;
let piotrsProject: Awaited<ReturnType<typeof createProject>>;
let asAnna: Session;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  annasProject = await createProject(db, { name: "Harbour Bridge", memberIds: [team.anna.id] });
  piotrsProject = await createProject(db, { name: "Airport Terminal", memberIds: [team.piotr.id] });
  asAnna = await sessionOf(app, team.anna.id);
  clock.set("2026-12-01T08:00+01:00");
});

afterAll(async () => {
  await app.close();
});

function submitAnnasWeek(isoYear: number, isoWeek: number): Promise<void> {
  return lockWeek(db, {
    userId: team.anna.id,
    isoYear,
    isoWeek,
    status: "submitted",
    deciderId: team.maria.id,
  });
}

describe("POST /api/timer/start", () => {
  it("R-4.2.1 starts a timer on a project and logs time_entry.started", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T08:15+01:00");

    const response = await asAnna.post(TIMER_START, { projectId: annasProject.id });

    expect(response.statusCode).toBe(200);
    const today = response.json<Today>();
    expect(today.runningEntry).toMatchObject({
      workDayId: today.workDay?.id,
      projectId: annasProject.id,
      category: null,
      startedAt: "2026-12-01T07:15:00.000Z",
      endedAt: null,
    });
    expect(await entriesOf(db, team.anna.id)).toEqual([today.runningEntry]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toEqual({
      action: "time_entry.started",
      entityId: today.runningEntry?.id,
      actorId: team.anna.id,
      subjectUserId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      occurredAt: "2026-12-01T07:15:00.000Z",
    });
  });

  it("O-21 returns 400 for a body with both a project and a category", async () => {
    await asAnna.post(CLOCK_IN);

    const response = await asAnna.post(TIMER_START, {
      projectId: annasProject.id,
      category: "general",
    });

    expect(response.statusCode).toBe(400);
    expect(await entriesOf(db, team.anna.id)).toEqual([]);
  });

  it("R-4.2.3 returns 404 NOT_FOUND for a project the user is not a member of", async () => {
    await asAnna.post(CLOCK_IN);

    const response = await asAnna.post(TIMER_START, { projectId: piotrsProject.id });

    expect(response.statusCode).toBe(404);
    expect(errorCodeOf(response)).toBe("NOT_FOUND");
    expect(await entriesOf(db, team.anna.id)).toEqual([]);
  });

  it("R-4.2.4 returns 409 NOT_CLOCKED_IN without an open work day", async () => {
    const response = await asAnna.post(TIMER_START, { category: "general" });

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("NOT_CLOCKED_IN");
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });

  it("R-4.2.5 R-4.2.6 R-4.2.9 a timer on Meeting stops the running one at the same minute", async () => {
    await asAnna.post(CLOCK_IN);
    await asAnna.post(TIMER_START, { projectId: annasProject.id });
    clock.set("2026-12-01T09:30:40+01:00");

    const response = await asAnna.post(TIMER_START, { category: "meeting" });

    expect(response.statusCode).toBe(200);
    expect(await entriesOf(db, team.anna.id)).toMatchObject([
      { projectId: annasProject.id, endedAt: "2026-12-01T08:30:00.000Z" },
      { category: "meeting", startedAt: "2026-12-01T08:30:00.000Z", endedAt: null },
    ]);
    expect(await auditActionsOf(db, team.anna.id)).toEqual([
      "work_day.clocked_in",
      "time_entry.started",
      "time_entry.stopped",
      "time_entry.started",
    ]);
  });

  it("O-20 returns 409 WEEK_LOCKED when the week of the open work day is locked", async () => {
    await asAnna.post(CLOCK_IN);
    await submitAnnasWeek(2026, 49);

    const response = await asAnna.post(TIMER_START, { category: "general" });

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("WEEK_LOCKED");
    expect(await entriesOf(db, team.anna.id)).toEqual([]);
  });

  it("O-8 O-24 allows a timer at Monday 01:00 in a Sunday night shift while Monday's week is submitted", async () => {
    await submitAnnasWeek(2026, 45);
    clock.set("2026-11-01T22:00+01:00");
    const workDayId = (await asAnna.post(CLOCK_IN)).json<Today>().workDay?.id;
    clock.set("2026-11-02T01:00+01:00");

    const response = await asAnna.post(TIMER_START, { category: "general" });

    expect(response.statusCode).toBe(200);
    expect(await entriesOf(db, team.anna.id)).toMatchObject([
      { workDayId, startedAt: "2026-11-02T00:00:00.000Z" },
    ]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toMatchObject({
      action: "time_entry.started",
      isoYear: 2026,
      isoWeek: 44,
    });
  });

  it("O-24 returns 409 WEEK_LOCKED at Monday 01:00 in a Sunday night shift when Sunday's week is locked", async () => {
    clock.set("2026-11-01T22:00+01:00");
    await asAnna.post(CLOCK_IN);
    await submitAnnasWeek(2026, 44);
    clock.set("2026-11-02T01:00+01:00");

    const response = await asAnna.post(TIMER_START, { category: "general" });

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("WEEK_LOCKED");
  });
});

describe("POST /api/timer/stop", () => {
  it("R-4.2.2 stops the timer, keeps the work day open and logs time_entry.stopped", async () => {
    await asAnna.post(CLOCK_IN);
    const entryId = (await asAnna.post(TIMER_START, { category: "general" })).json<Today>()
      .runningEntry?.id;
    clock.set("2026-12-01T09:00+01:00");

    const response = await asAnna.post(TIMER_STOP);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>()).toMatchObject({
      workDay: { clockedOutAt: null },
      runningEntry: null,
    });
    expect(await entriesOf(db, team.anna.id)).toMatchObject([
      { startedAt: "2026-12-01T07:00:00.000Z", endedAt: "2026-12-01T08:00:00.000Z" },
    ]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toEqual({
      action: "time_entry.stopped",
      entityId: entryId,
      actorId: team.anna.id,
      subjectUserId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      occurredAt: "2026-12-01T08:00:00.000Z",
    });
  });

  it("O-6 discards a timer stopped in the minute it started and logs time_entry.discarded", async () => {
    await asAnna.post(CLOCK_IN);
    clock.set("2026-12-01T09:00+01:00");
    const entryId = (await asAnna.post(TIMER_START, { category: "general" })).json<Today>()
      .runningEntry?.id;

    const response = await asAnna.post(TIMER_STOP);

    expect(response.statusCode).toBe(200);
    expect(response.json<Today>().runningEntry).toBeNull();
    expect(await entriesOf(db, team.anna.id)).toEqual([]);
    expect((await auditOf(db, team.anna.id)).at(-1)).toEqual({
      action: "time_entry.discarded",
      entityId: entryId,
      actorId: team.anna.id,
      subjectUserId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      occurredAt: "2026-12-01T08:00:00.000Z",
    });
  });
});

describe("timer authorization", () => {
  it.each([
    { id: "R-4.7.1", actor: "nobody", url: TIMER_STOP, status: 401, code: "UNAUTHENTICATED" },
    { id: "O-14", actor: "admin", url: TIMER_START, status: 403, code: "FORBIDDEN" },
  ])("$id $actor gets $status $code on POST $url", async ({ actor, url, status, code }) => {
    const headers = actor === "admin" ? { cookie: await login(app, team.ola.id) } : {};
    const payload = url === TIMER_START ? { category: "general" } : undefined;

    const response = await app.inject({ method: "POST", url, headers, payload });

    expect(response.statusCode).toBe(status);
    expect(errorCodeOf(response)).toBe(code);
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });
});
