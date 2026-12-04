import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createProject, createTeam } from "../support/fixtures";
import {
  auditRecords,
  berlin,
  expectError,
  findTimeEntry,
  insertBreak,
  insertLockedTimesheet,
  insertTimeEntry,
  insertWorkDay,
  send,
  timeEntriesOf,
  timeEntryShape,
  type TimeEntryShape,
} from "./helpers";

const { app, db, clock } = await createTestApp();
let team: Awaited<ReturnType<typeof createTeam>>;
let annasProject: Awaited<ReturnType<typeof createProject>>;
let piotrsProject: Awaited<ReturnType<typeof createProject>>;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  annasProject = await createProject(db, { name: "Harbour Bridge", memberIds: [team.anna.id] });
  piotrsProject = await createProject(db, { name: "Riverside", memberIds: [team.piotr.id] });
});

afterAll(async () => {
  await app.close();
});

function annasWorkDay(clockedInAt = "2026-12-01T07:00", clockedOutAt = "2026-12-01T15:30") {
  return insertWorkDay(db, team.anna.id, berlin(clockedInAt), berlin(clockedOutAt));
}

async function asAnna(
  method: "POST" | "PATCH" | "DELETE",
  url: string,
  payload: object,
): ReturnType<typeof send> {
  return send(app, await login(app, team.anna.id), method, url, payload);
}

function entryBody(
  startedAt: string,
  endedAt: string,
  bookedOn: object = { projectId: annasProject.id },
) {
  return {
    startedAt: berlin(startedAt),
    endedAt: berlin(endedAt),
    reason: "Forgot the timer",
    ...bookedOn,
  };
}

describe("POST /api/time-entries", () => {
  it("R-4.4.1 adds a project entry covering the whole work day and logs it", async () => {
    const workDay = await annasWorkDay();

    const response = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-01T07:00", "2026-12-01T15:30"),
    );

    expect(response.statusCode).toBe(201);
    const created = response.json<TimeEntryShape>();
    expect(created).toEqual({
      id: created.id,
      workDayId: workDay.id,
      projectId: annasProject.id,
      category: null,
      startedAt: berlin("2026-12-01T07:00"),
      endedAt: berlin("2026-12-01T15:30"),
    });
    expect(await findTimeEntry(db, created.id)).toMatchObject({ userId: team.anna.id });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "time_entry.created",
        entityId: created.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Forgot the timer",
        oldValue: null,
        newValue: created,
      }),
    ]);
  });

  it("O-29 returns 404 NOT_FOUND for a new entry on a project the caller is not a member of", async () => {
    await annasWorkDay();

    const response = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-01T08:00", "2026-12-01T09:00", { projectId: piotrsProject.id }),
    );

    expectError(response, 404, "NOT_FOUND");
    expect(await timeEntriesOf(db, team.anna.id)).toEqual([]);
  });

  it("R-4.2.8 rejects an entry with both or neither of project and category with 400 VALIDATION_FAILED", async () => {
    await annasWorkDay();

    const both = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-01T08:00", "2026-12-01T09:00", {
        projectId: annasProject.id,
        category: "general",
      }),
    );
    const neither = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-01T08:00", "2026-12-01T09:00", {}),
    );

    expectError(both, 400, "VALIDATION_FAILED");
    expectError(neither, 400, "VALIDATION_FAILED");
    expect(await timeEntriesOf(db, team.anna.id)).toEqual([]);
  });

  it("R-4.4.9 rejects a blank reason with 400 VALIDATION_FAILED", async () => {
    await annasWorkDay();

    const response = await asAnna("POST", "/api/time-entries", {
      ...entryBody("2026-12-01T08:00", "2026-12-01T09:00"),
      reason: "   ",
    });

    expectError(response, 400, "VALIDATION_FAILED");
    expect(await timeEntriesOf(db, team.anna.id)).toEqual([]);
  });

  it("R-4.4.7 accepts an entry in the open work day that ends now and rejects one that ends later with 400 TIME_IN_FUTURE", async () => {
    await insertWorkDay(db, team.anna.id, berlin("2026-12-02T08:00"), null);

    const endsNow = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-02T08:00", "2026-12-02T09:00"),
    );
    const endsLater = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-02T09:00", "2026-12-02T09:01"),
    );

    expect(endsNow.statusCode).toBe(201);
    expectError(endsLater, 400, "TIME_IN_FUTURE");
    expect(await timeEntriesOf(db, team.anna.id)).toHaveLength(1);
  });

  it("R-4.4.4 rejects an entry in a rejected week with 409 WEEK_LOCKED", async () => {
    await insertLockedTimesheet(
      db,
      team.anna.id,
      { isoYear: 2026, isoWeek: 49 },
      "rejected",
      team.maria.id,
    );
    await annasWorkDay();

    const response = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-01T08:00", "2026-12-01T09:00"),
    );

    expectError(response, 409, "WEEK_LOCKED");
    expect(await timeEntriesOf(db, team.anna.id)).toEqual([]);
    expect(await auditRecords(db)).toEqual([]);
  });

  it("R-4.4.6 lets only one of two parallel overlapping entries in, the other gets 409 TIME_OVERLAP", async () => {
    await annasWorkDay();
    const cookie = await login(app, team.anna.id);

    const responses = await Promise.all([
      send(
        app,
        cookie,
        "POST",
        "/api/time-entries",
        entryBody("2026-12-01T08:00", "2026-12-01T10:00"),
      ),
      send(
        app,
        cookie,
        "POST",
        "/api/time-entries",
        entryBody("2026-12-01T09:00", "2026-12-01T11:00"),
      ),
    ]);

    expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 409]);
    const rejected = responses.find((response) => response.statusCode === 409);
    expect(rejected?.json()).toMatchObject({ error: { code: "TIME_OVERLAP" } });
    expect(await timeEntriesOf(db, team.anna.id)).toHaveLength(1);
    expect(await auditRecords(db)).toHaveLength(1);
  });

  it("O-19 accepts an entry that overlaps a break", async () => {
    const workDay = await annasWorkDay();
    await insertBreak(db, workDay, berlin("2026-12-01T12:00"), berlin("2026-12-01T12:30"));

    const response = await asAnna(
      "POST",
      "/api/time-entries",
      entryBody("2026-12-01T08:00", "2026-12-01T15:30"),
    );

    expect(response.statusCode).toBe(201);
    expect(await timeEntriesOf(db, team.anna.id)).toHaveLength(1);
  });
});

describe("PATCH /api/time-entries/:id", () => {
  it("R-4.4.2 replaces an entry, moving it from a project to a category, and logs the old and the new value", async () => {
    const workDay = await annasWorkDay();
    const before = await insertTimeEntry(
      db,
      workDay,
      berlin("2026-12-01T08:00"),
      berlin("2026-12-01T10:00"),
      { projectId: annasProject.id },
    );

    const response = await asAnna(
      "PATCH",
      `/api/time-entries/${before.id}`,
      entryBody("2026-12-01T09:00", "2026-12-01T11:00", { category: "meeting" }),
    );

    const expected = {
      id: before.id,
      workDayId: workDay.id,
      projectId: null,
      category: "meeting",
      startedAt: berlin("2026-12-01T09:00"),
      endedAt: berlin("2026-12-01T11:00"),
    };
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expected);
    expect(await findTimeEntry(db, before.id)).toMatchObject({
      projectId: null,
      category: "meeting",
      startedAt: new Date(expected.startedAt),
      endedAt: new Date(expected.endedAt),
    });
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "time_entry.updated",
        entityId: before.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Forgot the timer",
        oldValue: timeEntryShape(before),
        newValue: expected,
      }),
    ]);
  });

  it("O-29 keeps the project of an entry when only its times change, even if the caller is no longer a member", async () => {
    const workDay = await annasWorkDay();
    const before = await insertTimeEntry(
      db,
      workDay,
      berlin("2026-12-01T08:00"),
      berlin("2026-12-01T10:00"),
      { projectId: piotrsProject.id },
    );

    const response = await asAnna(
      "PATCH",
      `/api/time-entries/${before.id}`,
      entryBody("2026-12-01T08:00", "2026-12-01T11:00", { projectId: piotrsProject.id }),
    );

    expect(response.statusCode).toBe(200);
    expect(await findTimeEntry(db, before.id)).toMatchObject({
      projectId: piotrsProject.id,
      endedAt: new Date(berlin("2026-12-01T11:00")),
    });
  });

  it("O-29 returns 404 NOT_FOUND when an edit moves an entry to a project the caller is not a member of", async () => {
    const workDay = await annasWorkDay();
    const before = await insertTimeEntry(
      db,
      workDay,
      berlin("2026-12-01T08:00"),
      berlin("2026-12-01T10:00"),
      { projectId: annasProject.id },
    );

    const response = await asAnna(
      "PATCH",
      `/api/time-entries/${before.id}`,
      entryBody("2026-12-01T08:00", "2026-12-01T10:00", { projectId: piotrsProject.id }),
    );

    expectError(response, 404, "NOT_FOUND");
    expect(await findTimeEntry(db, before.id)).toEqual(before);
    expect(await auditRecords(db)).toEqual([]);
  });

  it("O-26 rejects editing a running timer with 409 RECORD_RUNNING", async () => {
    const openWorkDay = await insertWorkDay(db, team.anna.id, berlin("2026-12-02T08:00"), null);
    const running = await insertTimeEntry(db, openWorkDay, berlin("2026-12-02T08:00"), null, {
      category: "general",
    });

    const response = await asAnna(
      "PATCH",
      `/api/time-entries/${running.id}`,
      entryBody("2026-12-02T08:00", "2026-12-02T08:30", { category: "general" }),
    );

    expectError(response, 409, "RECORD_RUNNING");
    expect(await findTimeEntry(db, running.id)).toEqual(running);
  });
});

describe("DELETE /api/time-entries/:id", () => {
  it("R-4.4.3 deletes an entry and logs the old value", async () => {
    const workDay = await annasWorkDay();
    const before = await insertTimeEntry(
      db,
      workDay,
      berlin("2026-12-01T08:00"),
      berlin("2026-12-01T10:00"),
      { category: "general" },
    );

    const response = await asAnna("DELETE", `/api/time-entries/${before.id}`, {
      reason: "Booked twice",
    });

    expect(response.statusCode).toBe(204);
    expect(await findTimeEntry(db, before.id)).toBeUndefined();
    expect(await auditRecords(db)).toEqual([
      expect.objectContaining({
        action: "time_entry.deleted",
        entityId: before.id,
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: "Booked twice",
        oldValue: timeEntryShape(before),
        newValue: null,
      }),
    ]);
  });
});

describe("authorization", () => {
  it("O-5 answers the owner's manager editing an entry with 404 NOT_FOUND and nothing changes", async () => {
    const workDay = await annasWorkDay();
    const before = await insertTimeEntry(
      db,
      workDay,
      berlin("2026-12-01T08:00"),
      berlin("2026-12-01T10:00"),
      { category: "general" },
    );

    const response = await send(
      app,
      await login(app, team.maria.id),
      "PATCH",
      `/api/time-entries/${before.id}`,
      entryBody("2026-12-01T08:00", "2026-12-01T11:00", { category: "general" }),
    );

    expectError(response, 404, "NOT_FOUND");
    expect(await findTimeEntry(db, before.id)).toEqual(before);
    expect(await auditRecords(db)).toEqual([]);
  });
});
