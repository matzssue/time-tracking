import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  auditRecords,
  berlin,
  breakShape,
  breaksOf,
  expectError,
  findBreak,
  insertBreak,
  insertLockedTimesheet,
  insertWorkDay,
  send,
  type BreakShape,
} from "./helpers";

const { app, db, clock } = await createTestApp();
let team: Awaited<ReturnType<typeof createTeam>>;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
});

afterAll(async () => {
  await app.close();
});

function annasWorkDay(clockedInAt: string, clockedOutAt: string) {
  return insertWorkDay(db, team.anna.id, berlin(clockedInAt), berlin(clockedOutAt));
}

async function asAnna(
  method: "POST" | "PATCH" | "DELETE",
  url: string,
  payload: object,
): ReturnType<typeof send> {
  return send(app, await login(app, team.anna.id), method, url, payload);
}

describe("POST /api/breaks", () => {
  it("R-4.4.1 adds a break to the work day that contains it and logs it", async () => {
    await annasWorkDay("2026-12-01T07:00", "2026-12-01T11:00");
    const afternoon = await annasWorkDay("2026-12-01T12:00", "2026-12-01T16:00");

    const response = await asAnna("POST", "/api/breaks", {
      startedAt: berlin("2026-12-01T13:00"),
      endedAt: berlin("2026-12-01T13:30"),
      reason: "Forgot to start the break",
    });

    expect(response.statusCode).toBe(201);
    const created = response.json<BreakShape>();
    expect(created).toEqual({
      id: created.id,
      workDayId: afternoon.id,
      startedAt: berlin("2026-12-01T13:00"),
      endedAt: berlin("2026-12-01T13:30"),
    });
    expect(await findBreak(db, created.id)).toMatchObject({ userId: team.anna.id });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "break.created",
        entityId: created.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Forgot to start the break",
        oldValue: null,
        newValue: created,
      }),
    ]);
  });

  it("O-24 attaches a break after midnight to Sunday's night shift and logs it in Sunday's week", async () => {
    await insertLockedTimesheet(
      db,
      team.anna.id,
      { isoYear: 2026, isoWeek: 49 },
      "approved",
      team.maria.id,
    );
    const nightShift = await annasWorkDay("2026-11-29T22:00", "2026-11-30T06:00");

    const response = await asAnna("POST", "/api/breaks", {
      startedAt: berlin("2026-11-30T01:00"),
      endedAt: berlin("2026-11-30T01:30"),
      reason: "Forgot to start the break",
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ workDayId: nightShift.id });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({ isoYear: 2026, isoWeek: 48 }),
    ]);
  });

  it("O-24 rejects a break after midnight when Sunday's week is approved with 409 WEEK_LOCKED", async () => {
    await insertLockedTimesheet(
      db,
      team.anna.id,
      { isoYear: 2026, isoWeek: 48 },
      "approved",
      team.maria.id,
    );
    await annasWorkDay("2026-11-29T22:00", "2026-11-30T06:00");

    const response = await asAnna("POST", "/api/breaks", {
      startedAt: berlin("2026-11-30T01:00"),
      endedAt: berlin("2026-11-30T01:30"),
      reason: "Forgot to start the break",
    });

    expectError(response, 409, "WEEK_LOCKED");
    expect(await breaksOf(db, team.anna.id)).toEqual([]);
    expect(await auditRecords(db)).toEqual([]);
  });

  it("O-26 rejects a break that runs past the end of the work day with 409 OUTSIDE_WORK_DAY", async () => {
    await annasWorkDay("2026-12-01T07:00", "2026-12-01T15:30");

    const response = await asAnna("POST", "/api/breaks", {
      startedAt: berlin("2026-12-01T15:00"),
      endedAt: berlin("2026-12-01T16:00"),
      reason: "Forgot to start the break",
    });

    expectError(response, 409, "OUTSIDE_WORK_DAY");
    expect(await breaksOf(db, team.anna.id)).toEqual([]);
  });

  it("R-4.4.5 rejects a break whose end is not after its start once cut to the minute with 400 INVALID_TIME_RANGE", async () => {
    await annasWorkDay("2026-12-01T07:00", "2026-12-01T15:30");

    const response = await asAnna("POST", "/api/breaks", {
      startedAt: "2026-12-01T09:00:10.000Z",
      endedAt: "2026-12-01T09:00:50.000Z",
      reason: "Forgot to start the break",
    });

    expectError(response, 400, "INVALID_TIME_RANGE");
    expect(await breaksOf(db, team.anna.id)).toEqual([]);
  });
});

describe("PATCH /api/breaks/:id", () => {
  it("R-4.4.2 replaces the times of a break and logs the old and the new value", async () => {
    const workDay = await annasWorkDay("2026-12-01T07:00", "2026-12-01T15:30");
    const before = await insertBreak(
      db,
      workDay,
      berlin("2026-12-01T12:00"),
      berlin("2026-12-01T12:30"),
    );

    const response = await asAnna("PATCH", `/api/breaks/${before.id}`, {
      startedAt: berlin("2026-12-01T12:15"),
      endedAt: berlin("2026-12-01T13:00"),
      reason: "Lunch was later",
    });

    const expected = {
      id: before.id,
      workDayId: workDay.id,
      startedAt: berlin("2026-12-01T12:15"),
      endedAt: berlin("2026-12-01T13:00"),
    };
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expected);
    expect(await findBreak(db, before.id)).toMatchObject({
      startedAt: new Date(expected.startedAt),
      endedAt: new Date(expected.endedAt),
    });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "break.updated",
        entityId: before.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Lunch was later",
        oldValue: breakShape(before),
        newValue: expected,
      }),
    ]);
  });

  it("R-4.4.4 rejects editing a break after midnight when Sunday's week is submitted with 409 WEEK_LOCKED (O-24)", async () => {
    await insertLockedTimesheet(
      db,
      team.anna.id,
      { isoYear: 2026, isoWeek: 48 },
      "submitted",
      team.maria.id,
    );
    const nightShift = await annasWorkDay("2026-11-29T22:00", "2026-11-30T06:00");
    const before = await insertBreak(
      db,
      nightShift,
      berlin("2026-11-30T01:00"),
      berlin("2026-11-30T01:30"),
    );

    const response = await asAnna("PATCH", `/api/breaks/${before.id}`, {
      startedAt: berlin("2026-11-30T01:00"),
      endedAt: berlin("2026-11-30T01:45"),
      reason: "The break was longer",
    });

    expectError(response, 409, "WEEK_LOCKED");
    expect(await findBreak(db, before.id)).toEqual(before);
    expect(await auditRecords(db)).toEqual([]);
  });

  it("O-26 rejects moving a break into another work day of the same date with 409 OUTSIDE_WORK_DAY", async () => {
    const morning = await annasWorkDay("2026-12-01T07:00", "2026-12-01T11:00");
    await annasWorkDay("2026-12-01T12:00", "2026-12-01T16:00");
    const before = await insertBreak(
      db,
      morning,
      berlin("2026-12-01T09:00"),
      berlin("2026-12-01T09:30"),
    );

    const response = await asAnna("PATCH", `/api/breaks/${before.id}`, {
      startedAt: berlin("2026-12-01T13:00"),
      endedAt: berlin("2026-12-01T13:30"),
      reason: "Wrong time",
    });

    expectError(response, 409, "OUTSIDE_WORK_DAY");
    expect(await findBreak(db, before.id)).toEqual(before);
  });
});

describe("DELETE /api/breaks/:id", () => {
  it("R-4.4.3 deletes a break and logs the old value", async () => {
    const workDay = await annasWorkDay("2026-12-01T07:00", "2026-12-01T15:30");
    const before = await insertBreak(
      db,
      workDay,
      berlin("2026-12-01T12:00"),
      berlin("2026-12-01T12:30"),
    );

    const response = await asAnna("DELETE", `/api/breaks/${before.id}`, {
      reason: "No break taken",
    });

    expect(response.statusCode).toBe(204);
    expect(await findBreak(db, before.id)).toBeUndefined();
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "break.deleted",
        entityId: before.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "No break taken",
        oldValue: breakShape(before),
        newValue: null,
      }),
    ]);
  });
});

describe("authorization", () => {
  it("O-5 answers the owner's manager deleting a break with 404 NOT_FOUND and nothing changes", async () => {
    const workDay = await annasWorkDay("2026-12-01T07:00", "2026-12-01T15:30");
    const before = await insertBreak(
      db,
      workDay,
      berlin("2026-12-01T12:00"),
      berlin("2026-12-01T12:30"),
    );

    const response = await send(
      app,
      await login(app, team.maria.id),
      "DELETE",
      `/api/breaks/${before.id}`,
      {
        reason: "No break taken",
      },
    );

    expectError(response, 404, "NOT_FOUND");
    expect(await findBreak(db, before.id)).toEqual(before);
    expect(await auditRecords(db)).toEqual([]);
  });
});
