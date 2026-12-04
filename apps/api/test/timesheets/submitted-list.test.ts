import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  insertTimesheet,
  iso,
  sessionOf,
  W48,
  W49,
  type SubmittedWeek,
  type Team,
} from "./helpers";

const { app, db, clock } = await createTestApp();

const SUBMITTED_LIST = "/api/timesheets?status=submitted";
const W47 = { isoYear: 2026, isoWeek: 47 };

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
  clock.set("2026-12-02T09:00+01:00");
  await insertTimesheet(db, team.anna.id, W49, {
    status: "submitted",
    submittedAt: "2026-12-01T18:00+01:00",
  });
  await insertTimesheet(db, team.piotr.id, W48, {
    status: "submitted",
    submittedAt: "2026-11-30T09:00+01:00",
  });
  await insertTimesheet(db, team.anna.id, W48, {
    status: "submitted",
    submittedAt: "2026-11-29T20:00+01:00",
  });
  await insertTimesheet(db, team.maria.id, W48, {
    status: "submitted",
    submittedAt: "2026-12-01T19:00+01:00",
  });
  await insertTimesheet(db, team.anna.id, W47, {
    status: "approved",
    decidedBy: team.maria.id,
    targetMinutes: 2400,
    actualMinutes: 2400,
  });
  await insertTimesheet(db, team.piotr.id, W47, {
    status: "rejected",
    decidedBy: team.tomasz.id,
    rejectionComment: "Friday is missing.",
  });
});

afterAll(async () => {
  await app.close();
});

describe("GET /api/timesheets?status=submitted", () => {
  it("R-3.4 R-5.14 shows a manager only the submitted weeks of their team, oldest submit first", async () => {
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.get(SUBMITTED_LIST);

    expect(response.statusCode).toBe(200);
    expect(response.json<SubmittedWeek[]>()).toEqual([
      {
        userId: team.anna.id,
        userName: "Anna",
        ...W48,
        submittedAt: iso("2026-11-29T20:00+01:00"),
      },
      {
        userId: team.anna.id,
        userName: "Anna",
        ...W49,
        submittedAt: iso("2026-12-01T18:00+01:00"),
      },
    ]);
  });

  it("R-3.6 O-2 shows an admin every submitted week, managers' weeks included", async () => {
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get(SUBMITTED_LIST);

    expect(response.statusCode).toBe(200);
    expect(response.json<SubmittedWeek[]>().map((week) => [week.userName, week.isoWeek])).toEqual([
      ["Anna", 48],
      ["Piotr", 48],
      ["Anna", 49],
      ["Maria", 48],
    ]);
  });

  it("R-4.7.2 answers 403 to an employee, who has no team", async () => {
    const asAnna = await sessionOf(app, team.anna.id);

    const response = await asAnna.get(SUBMITTED_LIST);

    expect(response.statusCode).toBe(403);
  });
});
