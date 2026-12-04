import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam, createWorkModel } from "../support/fixtures";
import {
  errorCodeOf,
  FULL_TIME,
  insertBreak,
  insertTimesheet,
  insertWorkDay,
  iso,
  sessionOf,
  timesheetAuditOf,
  timesheetOf,
  UNKNOWN_USER_ID,
  W48,
  W49,
  weekUrl,
  type Team,
  type TimesheetWeek,
} from "./helpers";

const { app, db, clock } = await createTestApp();

const NOW = "2026-12-02T09:00+01:00";
const COMMENT = "Friday is missing.";

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  clock.set(NOW);
});

afterAll(async () => {
  await app.close();
});

async function decide(
  actorId: string,
  ownerId: string,
  action: "approve" | "reject",
  week = W48,
): Promise<LightMyRequestResponse> {
  const session = await sessionOf(app, actorId);
  return session.post(
    weekUrl(ownerId, week, action),
    action === "reject" ? { comment: COMMENT } : undefined,
  );
}

async function submitAnnasRecordedWeek48(): Promise<string> {
  await createWorkModel(db, { userId: team.anna.id, validFrom: "2026-01-01", ...FULL_TIME });
  const monday = await insertWorkDay(
    db,
    team.anna.id,
    "2026-11-23T07:00+01:00",
    "2026-11-23T15:30+01:00",
  );
  await insertBreak(db, monday, "2026-11-23T12:00+01:00", "2026-11-23T12:30+01:00");
  await insertWorkDay(db, team.anna.id, "2026-11-24T07:00+01:00", "2026-11-24T17:00+01:00");
  return insertTimesheet(db, team.anna.id, W48, { status: "submitted" });
}

describe("who may approve or reject a submitted week", () => {
  it.each([
    { id: "O-22", actor: "ola", action: "approve", owner: "anna", expected: 200 },
    { id: "O-2", actor: "ola", action: "approve", owner: "maria", expected: 200 },
    { id: "R-4.7.5", actor: "maria", action: "approve", owner: "maria", expected: 403 },
    { id: "R-4.7.5", actor: "maria", action: "reject", owner: "maria", expected: 403 },
    { id: "O-5", actor: "anna", action: "approve", owner: "unknown", expected: 403 },
    { id: "R-4.7.3", actor: "maria", action: "approve", owner: "piotr", expected: 404 },
    { id: "O-5", actor: "maria", action: "approve", owner: "unknown", expected: 404 },
  ] as const)(
    "$id $actor calling $action on the week of $owner gets $expected",
    async ({ actor, action, owner, expected }) => {
      const ownerId = owner === "unknown" ? UNKNOWN_USER_ID : team[owner].id;
      if (owner !== "unknown") {
        await insertTimesheet(db, ownerId, W48, { status: "submitted" });
      }

      const response = await decide(team[actor].id, ownerId, action);

      expect(response.statusCode).toBe(expected);
      if (expected !== 200 && owner !== "unknown") {
        expect(await timesheetOf(db, ownerId, W48)).toMatchObject({ status: "submitted" });
      }
    },
  );
});

describe("POST /api/timesheets/:userId/:isoYear/:isoWeek/approve", () => {
  it("R-4.5.12 R-3.5 R-4.8.4 O-15 lets the owner's manager approve a submitted week, saves its target and actual minutes and logs it", async () => {
    const timesheetId = await submitAnnasRecordedWeek48();

    const response = await decide(team.maria.id, team.anna.id, "approve");

    expect(response.statusCode).toBe(200);
    const row = await timesheetOf(db, team.anna.id, W48);
    expect(row).toMatchObject({
      status: "approved",
      decidedBy: team.maria.id,
      targetMinutes: 2400,
      actualMinutes: 1080,
      rejectionComment: null,
    });
    expect(row?.decidedAt?.toISOString()).toBe(iso(NOW));
    expect(await timesheetAuditOf(db, team.anna.id)).toEqual([
      {
        action: "timesheet.approved",
        actorId: team.maria.id,
        subjectUserId: team.anna.id,
        entityId: timesheetId,
        isoYear: 2026,
        isoWeek: 48,
        reason: null,
        occurredAt: iso(NOW),
      },
    ]);
  });

  it("R-4.5.9 O-15 keeps the saved totals of an approved week after a later work model change", async () => {
    await submitAnnasRecordedWeek48();
    await decide(team.maria.id, team.anna.id, "approve");
    await createWorkModel(db, {
      userId: team.anna.id,
      validFrom: "2026-11-23",
      weeklyMinutes: 1200,
      workingWeekdays: [1, 2, 3],
    });
    await insertWorkDay(db, team.anna.id, "2026-11-25T07:00+01:00", "2026-11-25T09:00+01:00");

    const asAnna = await sessionOf(app, team.anna.id);
    const response = await asAnna.get(weekUrl(team.anna.id, W48));

    const week = response.json<TimesheetWeek>();
    expect(week).toMatchObject({
      status: "approved",
      decidedAt: iso(NOW),
      targetMinutes: 2400,
      actualMinutes: 1080,
      differenceMinutes: -1320,
    });
    expect(week.days.map((day) => day.targetMinutes)).toEqual([400, 400, 400, 0, 0, 0, 0]);
  });

  it("R-4.5.12 answers 409 INVALID_STATUS for a week without a timesheet and creates none", async () => {
    const response = await decide(team.maria.id, team.anna.id, "approve", W49);

    expect([response.statusCode, errorCodeOf(response)]).toEqual([409, "INVALID_STATUS"]);
    expect(await timesheetOf(db, team.anna.id, W49)).toBeUndefined();
  });

  it("R-4.5.12 lets only one of two simultaneous approvals through", async () => {
    await submitAnnasRecordedWeek48();
    const asMaria = await sessionOf(app, team.maria.id);
    const asOla = await sessionOf(app, team.ola.id);

    const responses = await Promise.all([
      asMaria.post(weekUrl(team.anna.id, W48, "approve")),
      asOla.post(weekUrl(team.anna.id, W48, "approve")),
    ]);

    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    const audit = await timesheetAuditOf(db, team.anna.id);
    expect(audit.map((record) => record.action)).toEqual(["timesheet.approved"]);
  });
});

describe("POST /api/timesheets/:userId/:isoYear/:isoWeek/reject", () => {
  it("R-4.5.13 R-4.5.14 R-4.8.5 rejects a submitted week with the comment and logs the comment as the reason", async () => {
    const timesheetId = await submitAnnasRecordedWeek48();

    const response = await decide(team.maria.id, team.anna.id, "reject");

    expect(response.statusCode).toBe(200);
    const row = await timesheetOf(db, team.anna.id, W48);
    expect(row).toMatchObject({
      status: "rejected",
      decidedBy: team.maria.id,
      rejectionComment: COMMENT,
      targetMinutes: null,
      actualMinutes: null,
    });
    expect(row?.decidedAt?.toISOString()).toBe(iso(NOW));
    expect(await timesheetAuditOf(db, team.anna.id)).toEqual([
      {
        action: "timesheet.rejected",
        actorId: team.maria.id,
        subjectUserId: team.anna.id,
        entityId: timesheetId,
        isoYear: 2026,
        isoWeek: 48,
        reason: COMMENT,
        occurredAt: iso(NOW),
      },
    ]);
  });

  it("R-4.5.14 answers 400 VALIDATION_FAILED for a blank comment and leaves the week submitted", async () => {
    await insertTimesheet(db, team.anna.id, W48, { status: "submitted" });
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.post(weekUrl(team.anna.id, W48, "reject"), { comment: "   " });

    expect([response.statusCode, errorCodeOf(response)]).toEqual([400, "VALIDATION_FAILED"]);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "submitted" });
  });

  it("R-4.5.13 answers 409 INVALID_STATUS for an approved week and keeps its totals", async () => {
    await insertTimesheet(db, team.anna.id, W48, {
      status: "approved",
      decidedBy: team.maria.id,
      targetMinutes: 2400,
      actualMinutes: 2400,
    });

    const response = await decide(team.maria.id, team.anna.id, "reject");

    expect([response.statusCode, errorCodeOf(response)]).toEqual([409, "INVALID_STATUS"]);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({
      status: "approved",
      targetMinutes: 2400,
    });
  });
});
