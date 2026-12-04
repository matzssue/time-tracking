import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  NOW,
  UNKNOWN_ID,
  auditRecords,
  berlin,
  expectError,
  findWorkDay,
  insertLockedTimesheet,
  insertTimeEntry,
  insertBreak,
  insertWorkDay,
  send,
  workDayShape,
  workDaysOf,
  type WorkDayShape,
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

function annasClosedWorkDay(clockedInAt = "2026-12-01T07:00", clockedOutAt = "2026-12-01T15:30") {
  return insertWorkDay(db, team.anna.id, berlin(clockedInAt), berlin(clockedOutAt));
}

async function asAnna(
  method: "POST" | "PATCH" | "DELETE",
  url: string,
  payload: object,
): ReturnType<typeof send> {
  return send(app, await login(app, team.anna.id), method, url, payload);
}

describe("POST /api/work-days", () => {
  it("R-4.4.1 adds a closed work day cut to the minute and logs it with the trimmed reason", async () => {
    const response = await asAnna("POST", "/api/work-days", {
      clockedInAt: "2026-12-01T06:00:42.123Z",
      clockedOutAt: "2026-12-01T14:30:59.999Z",
      reason: "  Forgot to clock in  ",
    });

    expect(response.statusCode).toBe(201);
    const workDay = response.json<WorkDayShape>();
    expect(workDay).toEqual({
      id: workDay.id,
      clockedInAt: berlin("2026-12-01T07:00"),
      clockedOutAt: berlin("2026-12-01T15:30"),
    });
    expect(await findWorkDay(db, workDay.id)).toMatchObject({ userId: team.anna.id });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "work_day.created",
        entityId: workDay.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        occurredAt: new Date(NOW),
        isoYear: 2026,
        isoWeek: 49,
        reason: "Forgot to clock in",
        oldValue: null,
        newValue: workDay,
      }),
    ]);
  });

  it("O-18 rejects a work day that overlaps the open work day with 409 TIME_OVERLAP", async () => {
    await insertWorkDay(db, team.anna.id, berlin("2026-12-02T08:00"), null);

    const response = await asAnna("POST", "/api/work-days", {
      clockedInAt: berlin("2026-12-02T08:10"),
      clockedOutAt: berlin("2026-12-02T08:40"),
      reason: "Forgot to clock in",
    });

    expectError(response, 409, "TIME_OVERLAP");
    expect(await workDaysOf(db, team.anna.id)).toHaveLength(1);
    expect(await auditRecords(db)).toEqual([]);
  });

  it("R-4.4.4 rejects a new work day in a submitted week with 409 WEEK_LOCKED", async () => {
    await insertLockedTimesheet(
      db,
      team.anna.id,
      { isoYear: 2026, isoWeek: 49 },
      "submitted",
      team.maria.id,
    );

    const response = await asAnna("POST", "/api/work-days", {
      clockedInAt: berlin("2026-12-01T07:00"),
      clockedOutAt: berlin("2026-12-01T15:30"),
      reason: "Forgot to clock in",
    });

    expectError(response, 409, "WEEK_LOCKED");
    expect(await workDaysOf(db, team.anna.id)).toEqual([]);
    expect(await auditRecords(db)).toEqual([]);
  });

  it("R-4.10.3 puts a clock-in at 00:30 on Monday Berlin time into Monday's week, not the locked Sunday week", async () => {
    await insertLockedTimesheet(
      db,
      team.anna.id,
      { isoYear: 2026, isoWeek: 48 },
      "approved",
      team.maria.id,
    );

    const response = await asAnna("POST", "/api/work-days", {
      clockedInAt: berlin("2026-11-30T00:30"),
      clockedOutAt: berlin("2026-11-30T06:00"),
      reason: "Night shift",
    });

    expect(response.statusCode).toBe(201);
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({ isoYear: 2026, isoWeek: 49 }),
    ]);
  });
});

describe("PATCH /api/work-days/:id", () => {
  it("R-4.4.2 replaces the times of a closed work day and logs the old and the new value", async () => {
    const before = await annasClosedWorkDay();

    const response = await asAnna("PATCH", `/api/work-days/${before.id}`, {
      clockedInAt: berlin("2026-12-01T06:45"),
      clockedOutAt: berlin("2026-12-01T15:00"),
      reason: "Started earlier",
    });

    const expected = {
      id: before.id,
      clockedInAt: berlin("2026-12-01T06:45"),
      clockedOutAt: berlin("2026-12-01T15:00"),
    };
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expected);
    expect(await findWorkDay(db, before.id)).toMatchObject({
      clockedInAt: new Date(expected.clockedInAt),
      clockedOutAt: new Date(expected.clockedOutAt),
    });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "work_day.updated",
        entityId: before.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Started earlier",
        oldValue: workDayShape(before),
        newValue: expected,
      }),
    ]);
  });

  it("O-25 rejects moving the clock-in into another ISO week with 409 WEEK_CHANGE_NOT_ALLOWED", async () => {
    const before = await annasClosedWorkDay("2026-11-30T07:00", "2026-11-30T15:00");

    const response = await asAnna("PATCH", `/api/work-days/${before.id}`, {
      clockedInAt: berlin("2026-11-29T07:00"),
      clockedOutAt: berlin("2026-11-29T15:00"),
      reason: "Wrong day",
    });

    expectError(response, 409, "WEEK_CHANGE_NOT_ALLOWED");
    expect(await findWorkDay(db, before.id)).toEqual(before);
  });

  it("O-26 rejects a change that leaves a break or an entry outside the work day with 409 OUTSIDE_WORK_DAY", async () => {
    const before = await annasClosedWorkDay();
    await insertBreak(db, before, berlin("2026-12-01T07:15"), berlin("2026-12-01T07:45"));
    await insertTimeEntry(db, before, berlin("2026-12-01T14:00"), berlin("2026-12-01T15:30"), {
      category: "general",
    });
    const url = `/api/work-days/${before.id}`;

    const cutsOffTheBreak = await asAnna("PATCH", url, {
      clockedInAt: berlin("2026-12-01T07:30"),
      clockedOutAt: berlin("2026-12-01T15:30"),
      reason: "Started later",
    });
    const cutsOffTheEntry = await asAnna("PATCH", url, {
      clockedInAt: berlin("2026-12-01T07:00"),
      clockedOutAt: berlin("2026-12-01T15:00"),
      reason: "Left earlier",
    });

    expectError(cutsOffTheBreak, 409, "OUTSIDE_WORK_DAY");
    expectError(cutsOffTheEntry, 409, "OUTSIDE_WORK_DAY");
    expect(await findWorkDay(db, before.id)).toEqual(before);
  });

  it("O-26 rejects editing the open work day with 409 RECORD_RUNNING", async () => {
    const open = await insertWorkDay(db, team.anna.id, berlin("2026-12-02T08:00"), null);

    const response = await asAnna("PATCH", `/api/work-days/${open.id}`, {
      clockedInAt: berlin("2026-12-02T08:00"),
      clockedOutAt: berlin("2026-12-02T08:30"),
      reason: "Forgot to clock out",
    });

    expectError(response, 409, "RECORD_RUNNING");
    expect(await findWorkDay(db, open.id)).toEqual(open);
  });
});

describe("DELETE /api/work-days/:id", () => {
  it("R-4.4.3 deletes an empty closed work day and logs the old value", async () => {
    const before = await annasClosedWorkDay();

    const response = await asAnna("DELETE", `/api/work-days/${before.id}`, {
      reason: "Recorded twice",
    });

    expect(response.statusCode).toBe(204);
    expect(await findWorkDay(db, before.id)).toBeUndefined();
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "work_day.deleted",
        entityId: before.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Recorded twice",
        oldValue: workDayShape(before),
        newValue: null,
      }),
    ]);
  });

  it("O-26 rejects deleting a work day that still has an entry with 409 WORK_DAY_NOT_EMPTY", async () => {
    const before = await annasClosedWorkDay();
    await insertTimeEntry(db, before, berlin("2026-12-01T08:00"), berlin("2026-12-01T09:00"), {
      category: "meeting",
    });

    const response = await asAnna("DELETE", `/api/work-days/${before.id}`, {
      reason: "Recorded twice",
    });

    expectError(response, 409, "WORK_DAY_NOT_EMPTY");
    expect(await findWorkDay(db, before.id)).toEqual(before);
  });
});

describe("authorization", () => {
  it.each([
    {
      id: "R-4.7.2",
      actor: "piotr",
      method: "PATCH",
      target: "anna's work day",
      expected: 404,
      code: "NOT_FOUND",
    },
    {
      id: "O-5",
      actor: "maria",
      method: "DELETE",
      target: "anna's work day",
      expected: 404,
      code: "NOT_FOUND",
    },
    {
      id: "R-4.7.6",
      actor: "anna",
      method: "PATCH",
      target: "an unknown id",
      expected: 404,
      code: "NOT_FOUND",
    },
    {
      id: "O-14",
      actor: "ola",
      method: "PATCH",
      target: "anna's work day",
      expected: 403,
      code: "FORBIDDEN",
    },
    {
      id: "O-14",
      actor: "ola",
      method: "POST",
      target: "a new work day",
      expected: 403,
      code: "FORBIDDEN",
    },
    {
      id: "R-4.7.1",
      actor: null,
      method: "POST",
      target: "a new work day",
      expected: 401,
      code: "UNAUTHENTICATED",
    },
  ] as const)(
    "$id $actor $method on $target gets $expected $code and nothing changes",
    async ({ actor, method, target, expected, code }) => {
      const workDay = await annasClosedWorkDay();
      const id = target === "an unknown id" ? UNKNOWN_ID : workDay.id;
      const url = method === "POST" ? "/api/work-days" : `/api/work-days/${id}`;
      const times = {
        clockedInAt: berlin("2026-11-30T07:00"),
        clockedOutAt: berlin("2026-11-30T15:00"),
      };
      const payload = method === "DELETE" ? { reason: "Wrong" } : { ...times, reason: "Wrong" };
      const cookie = actor === null ? undefined : await login(app, team[actor].id);

      const response = await send(app, cookie, method, url, payload);

      expectError(response, expected, code);
      expect(await workDaysOf(db, team.anna.id)).toEqual([workDay]);
      expect(await auditRecords(db)).toEqual([]);
    },
  );
});
