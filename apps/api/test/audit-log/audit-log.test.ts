import type { AuditLogResponse, UserHistoryResponse } from "@time-tracking/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog } from "../../src/db/schema";
import { createTestApp, login } from "../support/app";
import { resetApiTest } from "../support/database";
import { createProject, createTeam, createUser } from "../support/fixtures";
import { errorCodeOf, iso, sessionOf, W49, type Team } from "../timesheets/helpers";
import { auditRecordsOf, insertAuditRecord } from "./helpers";

const { app, db, clock } = await createTestApp();

const WORK_DAY_ID = "11111111-1111-4111-8111-111111111111";
const BREAK_ID = "22222222-2222-4222-8222-222222222222";
const ENTRY_ID = "33333333-3333-4333-8333-333333333333";
const TIMESHEET_ID = "44444444-4444-4444-8444-444444444444";
const CORRECTION_ID = "55555555-5555-4555-8555-555555555555";

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  clock.set("2026-12-04T09:00+01:00");
});

afterAll(async () => {
  await app.close();
});

function insertAnnasClockIn(occurredAt: string): Promise<number> {
  return insertAuditRecord(db, {
    occurredAt,
    actorId: team.anna.id,
    action: "work_day.clocked_in",
    entityId: WORK_DAY_ID,
    subjectUserId: team.anna.id,
    week: W49,
  });
}

describe("GET /api/audit-log", () => {
  it("R-4.8.14 R-4.8.8 R-4.8.9 R-4.8.10 R-4.8.11 shows the admin every record of every user, newest first, with who, when, what and why", async () => {
    const clockInId = await insertAuditRecord(db, {
      occurredAt: "2026-12-01T07:00+01:00",
      actorId: team.anna.id,
      action: "work_day.clocked_in",
      entityId: WORK_DAY_ID,
      subjectUserId: team.anna.id,
      week: W49,
      newValue: { clockedInAt: "2026-12-01T06:00:00.000Z" },
    });
    const entryChangeId = await insertAuditRecord(db, {
      occurredAt: "2026-12-02T17:00+01:00",
      actorId: team.piotr.id,
      action: "time_entry.updated",
      entityId: ENTRY_ID,
      subjectUserId: team.piotr.id,
      week: W49,
      oldValue: { category: "meeting" },
      newValue: { category: "general" },
      reason: "Wrong category",
    });
    const correctionId = await insertAuditRecord(db, {
      occurredAt: "2026-12-03T10:00+01:00",
      actorId: team.ola.id,
      action: "overtime.corrected",
      entityId: CORRECTION_ID,
      subjectUserId: team.anna.id,
      week: null,
      newValue: { minutes: 120 },
      reason: "Saturday on site in October",
    });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get("/api/audit-log");

    expect(response.statusCode).toBe(200);
    expect(response.json<AuditLogResponse>().records).toMatchObject([
      {
        id: correctionId,
        occurredAt: iso("2026-12-03T10:00+01:00"),
        actor: { id: team.ola.id, name: "Ola" },
        action: "overtime.corrected",
        entityId: CORRECTION_ID,
        week: null,
        oldValue: null,
        newValue: { minutes: 120 },
        reason: "Saturday on site in October",
      },
      {
        id: entryChangeId,
        occurredAt: iso("2026-12-02T17:00+01:00"),
        actor: { id: team.piotr.id, name: "Piotr" },
        action: "time_entry.updated",
        entityId: ENTRY_ID,
        week: W49,
        oldValue: { category: "meeting" },
        newValue: { category: "general" },
        reason: "Wrong category",
      },
      {
        id: clockInId,
        actor: { id: team.anna.id, name: "Anna" },
        action: "work_day.clocked_in",
        reason: null,
      },
    ]);
  });

  it("R-4.8.14 names the user a record is about, not only who made it", async () => {
    await insertAuditRecord(db, {
      occurredAt: "2026-12-03T10:00+01:00",
      actorId: team.ola.id,
      action: "overtime.corrected",
      entityId: CORRECTION_ID,
      subjectUserId: team.anna.id,
      week: null,
      reason: "Saturday on site in October",
    });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get("/api/audit-log");

    expect(response.json<AuditLogResponse>().records).toMatchObject([
      { actor: { id: team.ola.id, name: "Ola" }, subject: { id: team.anna.id, name: "Anna" } },
    ]);
  });

  it("R-4.8.2 names the projects the records of the page refer to", async () => {
    const kita = await createProject(db, { name: "Kita Sonnenschein" });
    await insertAuditRecord(db, {
      occurredAt: "2026-12-02T17:00+01:00",
      actorId: team.anna.id,
      action: "time_entry.deleted",
      entityId: ENTRY_ID,
      subjectUserId: team.anna.id,
      week: W49,
      oldValue: { projectId: kita.id },
      reason: "Booked on the wrong day",
    });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get("/api/audit-log");

    expect(response.json<AuditLogResponse>().projects).toEqual([
      { id: kita.id, name: "Kita Sonnenschein" },
    ]);
  });

  it("R-4.8.14 pages backwards with before and limit", async () => {
    await insertAnnasClockIn("2026-12-01T07:00+01:00");
    const second = await insertAnnasClockIn("2026-12-02T07:00+01:00");
    const third = await insertAnnasClockIn("2026-12-03T07:00+01:00");
    const fourth = await insertAnnasClockIn("2026-12-04T07:00+01:00");
    const fifth = await insertAnnasClockIn("2026-12-04T07:30+01:00");
    const asOla = await sessionOf(app, team.ola.id);

    const firstPage = await asOla.get("/api/audit-log?limit=2");
    const nextPage = await asOla.get(`/api/audit-log?before=${String(fourth)}&limit=2`);

    expect(firstPage.json<AuditLogResponse>().records.map((record) => record.id)).toEqual([
      fifth,
      fourth,
    ]);
    expect(nextPage.json<AuditLogResponse>().records.map((record) => record.id)).toEqual([
      third,
      second,
    ]);
  });

  it("R-4.8.14 answers 400 VALIDATION_FAILED for a limit that is not a number", async () => {
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get("/api/audit-log?limit=many");

    expect([response.statusCode, errorCodeOf(response)]).toEqual([400, "VALIDATION_FAILED"]);
  });

  it("R-4.7.1 O-5 answers 403 to a manager, because only an admin reads the whole log", async () => {
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.get("/api/audit-log");

    expect(response.statusCode).toBe(403);
  });

  it("R-4.8.12 R-4.8.13 has no route that changes or deletes an audit record", async () => {
    const recordId = await insertAnnasClockIn("2026-12-01T07:00+01:00");
    const cookie = await login(app, team.ola.id);
    const url = `/api/audit-log/${String(recordId)}`;

    const patched = await app.inject({
      method: "PATCH",
      url,
      headers: { cookie },
      payload: { reason: "Changed" },
    });
    const deleted = await app.inject({ method: "DELETE", url, headers: { cookie } });

    expect([patched.statusCode, deleted.statusCode]).toEqual([404, 404]);
    expect(await auditRecordsOf(db, team.anna.id)).toMatchObject([
      { id: recordId, action: "work_day.clocked_in", reason: null },
    ]);
    expect(await db.$count(auditLog)).toBe(1);
  });
});

describe("GET /api/users/:userId/history", () => {
  it("R-4.8.15 R-4.8.2 shows the owner the records of their own work days, breaks and entries, newest first, and nothing else", async () => {
    const clockInId = await insertAuditRecord(db, {
      occurredAt: "2026-12-01T07:00+01:00",
      actorId: team.anna.id,
      action: "work_day.clocked_in",
      entityId: WORK_DAY_ID,
      subjectUserId: team.anna.id,
      week: W49,
      newValue: { clockedInAt: "2026-12-01T06:00:00.000Z" },
    });
    const breakId = await insertAuditRecord(db, {
      occurredAt: "2026-12-01T17:00+01:00",
      actorId: team.anna.id,
      action: "break.created",
      entityId: BREAK_ID,
      subjectUserId: team.anna.id,
      week: W49,
      newValue: { startedAt: "2026-12-01T11:00:00.000Z", endedAt: "2026-12-01T11:30:00.000Z" },
      reason: "Forgot to start the break",
    });
    const entryId = await insertAuditRecord(db, {
      occurredAt: "2026-12-01T17:05+01:00",
      actorId: team.anna.id,
      action: "time_entry.updated",
      entityId: ENTRY_ID,
      subjectUserId: team.anna.id,
      week: W49,
      oldValue: { category: "meeting" },
      newValue: { category: "general" },
      reason: "Wrong category",
    });
    await insertAuditRecord(db, {
      occurredAt: "2026-12-02T08:00+01:00",
      actorId: team.anna.id,
      action: "timesheet.submitted",
      entityId: TIMESHEET_ID,
      subjectUserId: team.anna.id,
      week: W49,
    });
    await insertAuditRecord(db, {
      occurredAt: "2026-12-03T10:00+01:00",
      actorId: team.ola.id,
      action: "overtime.corrected",
      entityId: CORRECTION_ID,
      subjectUserId: team.anna.id,
      week: null,
      newValue: { minutes: 120 },
      reason: "Saturday on site in October",
    });
    await insertAuditRecord(db, {
      occurredAt: "2026-12-03T11:00+01:00",
      actorId: team.piotr.id,
      action: "time_entry.created",
      entityId: ENTRY_ID,
      subjectUserId: team.piotr.id,
      week: W49,
      reason: "Another user",
    });
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.get(`/api/users/${team.anna.id}/history`);

    expect(response.statusCode).toBe(200);
    const anna = { id: team.anna.id, name: "Anna" };
    expect(response.json<UserHistoryResponse>().records).toEqual([
      {
        id: entryId,
        occurredAt: iso("2026-12-01T17:05+01:00"),
        actor: anna,
        action: "time_entry.updated",
        entityId: ENTRY_ID,
        week: W49,
        oldValue: { category: "meeting" },
        newValue: { category: "general" },
        reason: "Wrong category",
      },
      {
        id: breakId,
        occurredAt: iso("2026-12-01T17:00+01:00"),
        actor: anna,
        action: "break.created",
        entityId: BREAK_ID,
        week: W49,
        oldValue: null,
        newValue: { startedAt: "2026-12-01T11:00:00.000Z", endedAt: "2026-12-01T11:30:00.000Z" },
        reason: "Forgot to start the break",
      },
      {
        id: clockInId,
        occurredAt: iso("2026-12-01T07:00+01:00"),
        actor: anna,
        action: "work_day.clocked_in",
        entityId: WORK_DAY_ID,
        week: W49,
        oldValue: null,
        newValue: { clockedInAt: "2026-12-01T06:00:00.000Z" },
        reason: null,
      },
    ]);
  });

  it("R-4.8.15 R-4.8.2 names the projects the records of the history refer to", async () => {
    const kita = await createProject(db, { name: "Kita Sonnenschein" });
    await insertAuditRecord(db, {
      occurredAt: "2026-12-02T17:00+01:00",
      actorId: team.anna.id,
      action: "time_entry.deleted",
      entityId: ENTRY_ID,
      subjectUserId: team.anna.id,
      week: W49,
      oldValue: { projectId: kita.id },
      reason: "Booked on the wrong day",
    });
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.get(`/api/users/${team.anna.id}/history`);

    expect(response.json<UserHistoryResponse>().projects).toEqual([
      { id: kita.id, name: "Kita Sonnenschein" },
    ]);
  });

  it.each([
    { id: "R-4.7.3 O-22", actor: "maria", who: "the owner's manager", expected: 200 },
    { id: "R-4.7.4", actor: "ola", who: "an admin", expected: 200 },
    { id: "R-4.7.6", actor: "tomasz", who: "the manager of another team", expected: 404 },
  ] as const)("$id $who reading Anna's history gets $expected", async ({ actor, expected }) => {
    await insertAnnasClockIn("2026-12-01T07:00+01:00");
    const session = await sessionOf(app, team[actor].id);

    const response = await session.get(`/api/users/${team.anna.id}/history`);

    expect(response.statusCode).toBe(expected);
  });

  it("O-14 answers 404 for the history of an admin, who records no time", async () => {
    const kasia = await createUser(db, { name: "Kasia", role: "admin" });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get(`/api/users/${kasia.id}/history`);

    expect(response.statusCode).toBe(404);
  });
});
