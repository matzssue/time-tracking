import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam, createWorkModel } from "../support/fixtures";
import {
  errorCodeOf,
  FULL_TIME,
  insertTimesheet,
  insertWorkDay,
  iso,
  sessionOf,
  timesheetAuditOf,
  timesheetOf,
  W48,
  W49,
  weekUrl,
  type Team,
  type TimesheetWeek,
} from "./helpers";

const { app, db, clock } = await createTestApp();

const NOW = "2026-12-02T09:00+01:00";
const COMMENT = "Friday is missing.";
const REASON = "Monday was booked on the wrong project.";

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  clock.set(NOW);
});

afterAll(async () => {
  await app.close();
});

function approveAnnasWeek48(): Promise<string> {
  return insertTimesheet(db, team.anna.id, W48, {
    status: "approved",
    decidedBy: team.maria.id,
    targetMinutes: 999,
    actualMinutes: 111,
  });
}

function rejectAnnasWeek48(): Promise<string> {
  return insertTimesheet(db, team.anna.id, W48, {
    status: "rejected",
    decidedBy: team.maria.id,
    rejectionComment: COMMENT,
  });
}

const openRowWithoutDecision = {
  status: "open",
  submittedAt: null,
  decidedBy: null,
  decidedAt: null,
  targetMinutes: null,
  actualMinutes: null,
};

describe("POST /api/timesheets/:userId/:isoYear/:isoWeek/reopen", () => {
  it("R-3.7 R-4.5.18 R-4.8.6 O-9 O-15 reopens an approved week, clears the saved totals and logs the reason", async () => {
    await createWorkModel(db, { userId: team.anna.id, validFrom: "2026-01-01", ...FULL_TIME });
    const timesheetId = await approveAnnasWeek48();
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(weekUrl(team.anna.id, W48, "reopen"), { reason: REASON });

    expect(response.statusCode).toBe(200);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject(openRowWithoutDecision);
    expect(await timesheetAuditOf(db, team.anna.id)).toEqual([
      {
        action: "timesheet.reopened",
        actorId: team.ola.id,
        subjectUserId: team.anna.id,
        entityId: timesheetId,
        isoYear: 2026,
        isoWeek: 48,
        reason: REASON,
        occurredAt: iso(NOW),
      },
    ]);
    const week = await asOla.get(weekUrl(team.anna.id, W48));
    expect(week.json<TimesheetWeek>()).toMatchObject({
      status: "open",
      targetMinutes: 2400,
      actualMinutes: 0,
    });
  });

  it("R-4.5.19 answers 400 VALIDATION_FAILED for a blank reason and keeps the week approved", async () => {
    await approveAnnasWeek48();
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(weekUrl(team.anna.id, W48, "reopen"), { reason: "   " });

    expect([response.statusCode, errorCodeOf(response)]).toEqual([400, "VALIDATION_FAILED"]);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "approved" });
  });

  it("R-4.5.18 answers 403 to the owner's manager, because only an admin reopens", async () => {
    await approveAnnasWeek48();
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.post(weekUrl(team.anna.id, W48, "reopen"), { reason: REASON });

    expect(response.statusCode).toBe(403);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "approved" });
  });

  it("O-9 answers 409 INVALID_STATUS for a week that is not approved", async () => {
    await insertTimesheet(db, team.anna.id, W48, { status: "submitted" });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(weekUrl(team.anna.id, W48, "reopen"), { reason: REASON });

    expect([response.statusCode, errorCodeOf(response)]).toEqual([409, "INVALID_STATUS"]);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "submitted" });
  });
});

describe("POST /api/timesheets/:userId/:isoYear/:isoWeek/reopen-rejected", () => {
  it("R-4.5.15 O-13 O-28 moves a rejected week back to open, keeps the comment and logs it", async () => {
    const timesheetId = await rejectAnnasWeek48();
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.post(weekUrl(team.anna.id, W48, "reopen-rejected"));

    expect(response.statusCode).toBe(200);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({
      ...openRowWithoutDecision,
      rejectionComment: COMMENT,
    });
    expect(await timesheetAuditOf(db, team.anna.id)).toMatchObject([
      {
        action: "timesheet.reopened_by_owner",
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        entityId: timesheetId,
        isoYear: 2026,
        isoWeek: 48,
        occurredAt: iso(NOW),
      },
    ]);
    const week = await asAnna.get(weekUrl(team.anna.id, W48));
    expect(week.json<TimesheetWeek>()).toMatchObject({
      status: "open",
      rejectionComment: COMMENT,
    });
  });

  it("O-14 answers 403 to an admin", async () => {
    await rejectAnnasWeek48();
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(weekUrl(team.anna.id, W48, "reopen-rejected"));

    expect(response.statusCode).toBe(403);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "rejected" });
  });

  it("R-4.7.6 answers 404 to the owner's manager", async () => {
    await rejectAnnasWeek48();
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.post(weekUrl(team.anna.id, W48, "reopen-rejected"));

    expect(response.statusCode).toBe(404);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "rejected" });
  });

  it("O-13 answers 409 INVALID_STATUS for a week that is not rejected", async () => {
    await approveAnnasWeek48();
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.post(weekUrl(team.anna.id, W48, "reopen-rejected"));

    expect([response.statusCode, errorCodeOf(response)]).toEqual([409, "INVALID_STATUS"]);
    expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "approved" });
  });
});

describe("the whole status flow", () => {
  it("R-4.5.11 R-4.5.13 R-4.5.15 R-4.5.12 R-4.5.18 O-28 rejects, reopens, approves, reopens and approves again with fresh totals", async () => {
    await createWorkModel(db, { userId: team.anna.id, validFrom: "2026-01-01", ...FULL_TIME });
    await insertWorkDay(db, team.anna.id, "2026-11-30T07:00+01:00", "2026-11-30T15:00+01:00");
    const asAnna = await sessionOf(app, team.anna.id);
    const asMaria = await sessionOf(app, team.maria.id);
    const asOla = await sessionOf(app, team.ola.id);
    const week = (action: "submit" | "approve" | "reject" | "reopen" | "reopen-rejected"): string =>
      weekUrl(team.anna.id, W49, action);

    expect((await asAnna.post(week("submit"))).statusCode).toBe(200);
    expect((await asMaria.post(week("reject"), { comment: COMMENT })).statusCode).toBe(200);
    expect((await asAnna.post(week("reopen-rejected"))).statusCode).toBe(200);
    const resubmitted = await asAnna.post(week("submit"));
    expect(resubmitted.json<TimesheetWeek>()).toMatchObject({
      status: "submitted",
      rejectionComment: null,
    });
    expect(await timesheetOf(db, team.anna.id, W49)).toMatchObject({ rejectionComment: null });
    expect((await asMaria.post(week("approve"))).statusCode).toBe(200);
    expect(await timesheetOf(db, team.anna.id, W49)).toMatchObject({ actualMinutes: 480 });
    expect((await asOla.post(week("reopen"), { reason: REASON })).statusCode).toBe(200);
    await insertWorkDay(db, team.anna.id, "2026-12-01T07:00+01:00", "2026-12-01T09:00+01:00");
    expect((await asAnna.post(week("submit"))).statusCode).toBe(200);
    expect((await asMaria.post(week("approve"))).statusCode).toBe(200);

    expect(await timesheetOf(db, team.anna.id, W49)).toMatchObject({
      status: "approved",
      targetMinutes: 2400,
      actualMinutes: 600,
    });
    const audit = await timesheetAuditOf(db, team.anna.id);
    expect(audit.map((record) => record.action)).toEqual([
      "timesheet.submitted",
      "timesheet.rejected",
      "timesheet.reopened_by_owner",
      "timesheet.submitted",
      "timesheet.approved",
      "timesheet.reopened",
      "timesheet.submitted",
      "timesheet.approved",
    ]);
  });
});
