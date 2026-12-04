import type { OvertimeAccount, OvertimeCorrection } from "@time-tracking/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, overtimeCorrections } from "../../src/db/schema";
import { createTestApp } from "../support/app";
import { resetApiTest, utc } from "../support/database";
import { createTeam, createUser, createWorkModel } from "../support/fixtures";
import {
  errorCodeOf,
  FULL_TIME,
  insertTimesheet,
  insertWorkDay,
  iso,
  sessionOf,
  UNKNOWN_USER_ID,
  W48,
  W49,
  W50,
  type Team,
  type Week,
} from "../timesheets/helpers";

const { app, db, clock } = await createTestApp();

const NOW = "2026-12-02T09:00+01:00";
const REASON = "Saturday on site in October";

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  clock.set(NOW);
});

afterAll(async () => {
  await app.close();
});

function approveAnnasWeek(
  week: Week,
  targetMinutes: number,
  actualMinutes: number,
): Promise<string> {
  return insertTimesheet(db, team.anna.id, week, {
    status: "approved",
    decidedBy: team.maria.id,
    targetMinutes,
    actualMinutes,
  });
}

async function insertCorrection(minutes: number, bookedAt: string): Promise<string> {
  const [row] = await db
    .insert(overtimeCorrections)
    .values({
      userId: team.anna.id,
      minutes,
      reason: REASON,
      bookedBy: team.ola.id,
      bookedAt: utc(bookedAt),
    })
    .returning();
  if (row === undefined) {
    throw new Error("The correction was not inserted.");
  }
  return row.id;
}

function correctionsUrl(userId: string): string {
  return `/api/overtime/${userId}/corrections`;
}

describe("GET /api/overtime/:userId", () => {
  it("R-4.6.1 R-4.6.6 R-4.6.7 O-15 shows the owner a balance from the saved totals of approved weeks plus corrections, with the history oldest first", async () => {
    await approveAnnasWeek(W49, 2400, 2310);
    await approveAnnasWeek(W48, 2400, 2460);
    const correctionId = await insertCorrection(120, "2026-11-25T10:00+01:00");
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.get(`/api/overtime/${team.anna.id}`);

    expect(response.statusCode).toBe(200);
    expect(response.json<OvertimeAccount>()).toEqual({
      userId: team.anna.id,
      balanceMinutes: 90,
      weeks: [
        {
          isoYear: 2026,
          isoWeek: 48,
          targetMinutes: 2400,
          actualMinutes: 2460,
          differenceMinutes: 60,
        },
        {
          isoYear: 2026,
          isoWeek: 49,
          targetMinutes: 2400,
          actualMinutes: 2310,
          differenceMinutes: -90,
        },
      ],
      corrections: [
        {
          id: correctionId,
          minutes: 120,
          reason: REASON,
          bookedAt: iso("2026-11-25T10:00+01:00"),
          bookedBy: { id: team.ola.id, name: "Ola" },
        },
      ],
    });
  });

  it("R-4.6.2 leaves out submitted, rejected and open weeks, even when they have recorded time", async () => {
    clock.set("2026-12-15T09:00+01:00");
    await createWorkModel(db, { userId: team.anna.id, validFrom: "2026-01-01", ...FULL_TIME });
    await approveAnnasWeek(W48, 2400, 2460);
    await insertWorkDay(db, team.anna.id, "2026-12-01T07:00+01:00", "2026-12-01T19:00+01:00");
    await insertTimesheet(db, team.anna.id, W49, { status: "submitted" });
    await insertWorkDay(db, team.anna.id, "2026-12-08T07:00+01:00", "2026-12-08T19:00+01:00");
    await insertTimesheet(db, team.anna.id, W50, {
      status: "rejected",
      decidedBy: team.maria.id,
      rejectionComment: "Tuesday is too long.",
    });
    await insertWorkDay(db, team.anna.id, "2026-12-14T07:00+01:00", "2026-12-14T19:00+01:00");
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.get(`/api/overtime/${team.anna.id}`);

    expect(response.statusCode).toBe(200);
    expect(response.json<OvertimeAccount>()).toMatchObject({
      balanceMinutes: 60,
      weeks: [{ isoYear: 2026, isoWeek: 48 }],
    });
  });

  it("R-4.6.8 R-4.6.9 carries the balance over the year end and counts 2026-W53 once, ordered by ISO year and week", async () => {
    clock.set("2027-01-12T09:00+01:00");
    await approveAnnasWeek({ isoYear: 2027, isoWeek: 1 }, 2400, 2395);
    await approveAnnasWeek({ isoYear: 2026, isoWeek: 10 }, 2400, 2430);
    await approveAnnasWeek({ isoYear: 2026, isoWeek: 53 }, 2400, 2415);
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.get(`/api/overtime/${team.anna.id}`);

    expect(response.json<OvertimeAccount>()).toMatchObject({
      balanceMinutes: 40,
      weeks: [
        { isoYear: 2026, isoWeek: 10, differenceMinutes: 30 },
        { isoYear: 2026, isoWeek: 53, differenceMinutes: 15 },
        { isoYear: 2027, isoWeek: 1, differenceMinutes: -5 },
      ],
    });
  });

  it.each([
    { id: "R-4.7.3", actor: "maria", who: "the owner's manager", expected: 200 },
    { id: "R-4.7.4", actor: "ola", who: "an admin", expected: 200 },
    { id: "R-4.7.6", actor: "tomasz", who: "the manager of another team", expected: 404 },
  ] as const)("$id $who reading Anna's overtime gets $expected", async ({ actor, expected }) => {
    await approveAnnasWeek(W48, 2400, 2460);
    const session = await sessionOf(app, team[actor].id);

    const response = await session.get(`/api/overtime/${team.anna.id}`);

    expect(response.statusCode).toBe(expected);
  });

  it("O-14 answers 404 for an admin, who has no overtime account", async () => {
    const kasia = await createUser(db, { name: "Kasia", role: "admin" });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get(`/api/overtime/${kasia.id}`);

    expect(response.statusCode).toBe(404);
  });
});

describe("POST /api/overtime/:userId/corrections", () => {
  it("R-3.8 R-4.6.3 R-4.6.4 R-4.8.7 books a minus correction for an employee and logs it with its reason", async () => {
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(correctionsUrl(team.anna.id), {
      minutes: -90,
      reason: REASON,
    });

    expect(response.statusCode).toBe(201);
    const rows = await db.select().from(overtimeCorrections);
    expect(rows).toMatchObject([
      {
        userId: team.anna.id,
        minutes: -90,
        reason: REASON,
        bookedBy: team.ola.id,
        bookedAt: utc(NOW),
      },
    ]);
    const correctionId = rows[0]?.id;
    expect(response.json<OvertimeCorrection>()).toEqual({
      id: correctionId,
      minutes: -90,
      reason: REASON,
      bookedAt: iso(NOW),
      bookedBy: { id: team.ola.id, name: "Ola" },
    });
    expect(await db.select().from(auditLog)).toMatchObject([
      {
        occurredAt: utc(NOW),
        actorId: team.ola.id,
        action: "overtime.corrected",
        entityId: correctionId,
        subjectUserId: team.anna.id,
        isoYear: null,
        isoWeek: null,
        newValue: { minutes: -90 },
        reason: REASON,
      },
    ]);
  });

  it("R-4.6.5 answers 400 VALIDATION_FAILED for a blank reason and books nothing", async () => {
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(correctionsUrl(team.anna.id), { minutes: 60, reason: "   " });

    expect([response.statusCode, errorCodeOf(response)]).toEqual([400, "VALIDATION_FAILED"]);
    expect(await db.$count(overtimeCorrections)).toBe(0);
    expect(await db.$count(auditLog)).toBe(0);
  });

  it("R-3.8 O-5 answers 403 to the employee's manager, because only an admin books corrections", async () => {
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.post(correctionsUrl(team.anna.id), {
      minutes: 60,
      reason: REASON,
    });

    expect(response.statusCode).toBe(403);
    expect(await db.$count(overtimeCorrections)).toBe(0);
    expect(await db.$count(auditLog)).toBe(0);
  });

  it("O-14 answers 404 for another admin, who has no overtime account, and books nothing", async () => {
    const kasia = await createUser(db, { name: "Kasia", role: "admin" });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(correctionsUrl(kasia.id), { minutes: 60, reason: REASON });

    expect(response.statusCode).toBe(404);
    expect(await db.$count(overtimeCorrections)).toBe(0);
    expect(await db.$count(auditLog)).toBe(0);
  });

  it("R-4.7.6 answers 404 for a user that does not exist", async () => {
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.post(correctionsUrl(UNKNOWN_USER_ID), {
      minutes: 60,
      reason: REASON,
    });

    expect(response.statusCode).toBe(404);
    expect(await db.$count(overtimeCorrections)).toBe(0);
  });
});
