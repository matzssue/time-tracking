import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  errorCodeOf,
  insertTimesheet,
  insertWorkDay,
  iso,
  sessionOf,
  timesheetAuditOf,
  timesheetOf,
  W48,
  W49,
  W50,
  weekUrl,
  type Team,
  type TimesheetWeek,
} from "./helpers";

const { app, db, clock } = await createTestApp();

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  clock.set("2026-12-02T09:00+01:00");
});

afterAll(async () => {
  await app.close();
});

async function submit(
  actorId: string,
  ownerId: string,
  week: { isoYear: number; isoWeek: number },
): Promise<LightMyRequestResponse> {
  const session = await sessionOf(app, actorId);
  return session.post(weekUrl(ownerId, week, "submit"));
}

describe("POST /api/timesheets/:userId/:isoYear/:isoWeek/submit", () => {
  it("R-4.5.11 R-4.8.3 O-12 submits the open current week before it ends and logs it", async () => {
    const response = await submit(team.anna.id, team.anna.id, W49);

    expect(response.statusCode).toBe(200);
    expect(response.json<TimesheetWeek>()).toMatchObject({
      userId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      status: "submitted",
      submittedAt: iso("2026-12-02T09:00+01:00"),
      decidedAt: null,
      rejectionComment: null,
    });
    const row = await timesheetOf(db, team.anna.id, W49);
    expect(row).toMatchObject({ status: "submitted", decidedBy: null });
    expect(row?.submittedAt?.toISOString()).toBe(iso("2026-12-02T09:00+01:00"));
    expect(await timesheetAuditOf(db, team.anna.id)).toEqual([
      {
        action: "timesheet.submitted",
        actorId: team.anna.id,
        subjectUserId: team.anna.id,
        entityId: row?.id,
        isoYear: 2026,
        isoWeek: 49,
        reason: null,
        occurredAt: iso("2026-12-02T09:00+01:00"),
      },
    ]);
  });

  it("O-27 R-4.10.4 answers 400 WEEK_IN_FUTURE until Monday 00:00 Berlin time of that week", async () => {
    clock.set("2026-12-06T23:59+01:00");
    const tooEarly = await submit(team.anna.id, team.anna.id, W50);

    expect([tooEarly.statusCode, errorCodeOf(tooEarly)]).toEqual([400, "WEEK_IN_FUTURE"]);
    expect(await timesheetOf(db, team.anna.id, W50)).toBeUndefined();

    clock.set("2026-12-07T00:00+01:00");
    const onTime = await submit(team.anna.id, team.anna.id, W50);

    expect(onTime.statusCode).toBe(200);
  });

  it("O-12 O-24 answers 409 WORK_DAY_OPEN for the week in which the open night shift started, not for the next one", async () => {
    clock.set("2026-11-30T03:00+01:00");
    await insertWorkDay(db, team.anna.id, "2026-11-29T22:00+01:00", null);

    const weekOfTheShift = await submit(team.anna.id, team.anna.id, W48);
    const weekOfNow = await submit(team.anna.id, team.anna.id, W49);

    expect([weekOfTheShift.statusCode, errorCodeOf(weekOfTheShift)]).toEqual([
      409,
      "WORK_DAY_OPEN",
    ]);
    expect(await timesheetOf(db, team.anna.id, W48)).toBeUndefined();
    expect(weekOfNow.statusCode).toBe(200);
  });

  it("R-4.5.16 answers 409 INVALID_STATUS for a week that is already submitted and changes nothing", async () => {
    await insertTimesheet(db, team.anna.id, W49, {
      status: "submitted",
      submittedAt: "2026-12-01T18:00+01:00",
    });

    const response = await submit(team.anna.id, team.anna.id, W49);

    expect([response.statusCode, errorCodeOf(response)]).toEqual([409, "INVALID_STATUS"]);
    const row = await timesheetOf(db, team.anna.id, W49);
    expect(row?.submittedAt?.toISOString()).toBe(iso("2026-12-01T18:00+01:00"));
    expect(await timesheetAuditOf(db, team.anna.id)).toEqual([]);
  });

  it("O-14 answers 403 to an admin, who does not record time", async () => {
    const response = await submit(team.ola.id, team.ola.id, W49);

    expect(response.statusCode).toBe(403);
    expect(await timesheetOf(db, team.ola.id, W49)).toBeUndefined();
  });

  it("R-4.7.6 answers 404 when the owner's manager submits the owner's week", async () => {
    const response = await submit(team.maria.id, team.anna.id, W49);

    expect(response.statusCode).toBe(404);
    expect(await timesheetOf(db, team.anna.id, W49)).toBeUndefined();
  });
});
