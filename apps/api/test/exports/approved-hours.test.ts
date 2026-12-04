import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createProject, createTeam } from "../support/fixtures";
import {
  errorCodeOf,
  insertBreak,
  insertEntry,
  insertTimesheet,
  insertWorkDay,
  sessionOf,
  W43,
  W49,
  W53,
  type Team,
  type Week,
} from "../timesheets/helpers";
import { parseCsv } from "./csv";

const { app, db, clock } = await createTestApp();

const HEADER = ["Employee", "Date", "Project or category", "Start", "End", "Break", "Net"];
const GENERAL = { category: "general" } as const;

let team: Team;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  team = await createTeam(db);
});

afterAll(async () => {
  await app.close();
});

function approveAnnasWeek(week: Week): Promise<string> {
  return insertTimesheet(db, team.anna.id, week, {
    status: "approved",
    decidedBy: team.maria.id,
    targetMinutes: 2400,
    actualMinutes: 2400,
  });
}

async function exportMonth(month: string): Promise<{ header: string[]; rows: string[][] }> {
  const asOla = await sessionOf(app, team.ola.id);
  const response = await asOla.get(`/api/exports/approved-hours.csv?month=${month}`);
  expect(response.statusCode).toBe(200);
  const [header = [], ...rows] = parseCsv(response.body);
  return { header, rows };
}

describe("GET /api/exports/approved-hours.csv", () => {
  it("R-3.9 R-4.9.1 R-4.9.2 O-16 O-3 exports one row per entry and one Unassigned row, with Berlin times, the break inside each row and net time as H:MM", async () => {
    clock.set("2026-12-08T09:00+01:00");
    const project = await createProject(db, { name: "Harbour Bridge", memberIds: [team.anna.id] });
    await approveAnnasWeek(W49);
    const tuesday = await insertWorkDay(
      db,
      team.anna.id,
      "2026-12-01T07:00+01:00",
      "2026-12-01T15:30+01:00",
    );
    await insertBreak(db, tuesday, "2026-12-01T12:00+01:00", "2026-12-01T12:30+01:00");
    await insertEntry(
      db,
      tuesday,
      { projectId: project.id },
      "2026-12-01T07:00+01:00",
      "2026-12-01T12:30+01:00",
    );
    await insertEntry(db, tuesday, GENERAL, "2026-12-01T12:30+01:00", "2026-12-01T14:30+01:00");
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get("/api/exports/approved-hours.csv?month=2026-12");

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/csv/);
    expect(response.headers["content-disposition"]).toBe(
      'attachment; filename="approved-hours-2026-12.csv"',
    );
    expect(response.body.startsWith("\uFEFF")).toBe(true);
    expect(response.body.endsWith("\r\n")).toBe(true);
    expect(parseCsv(response.body)).toEqual([
      HEADER,
      ["Anna", "2026-12-01", "Harbour Bridge", "07:00", "12:30", "0:30", "5:00"],
      ["Anna", "2026-12-01", "General", "12:30", "14:30", "0:00", "2:00"],
      ["Anna", "2026-12-01", "Unassigned", "14:30", "15:30", "0:00", "1:00"],
    ]);
  });

  it("R-4.9.3 leaves out weeks that are not approved, per employee", async () => {
    clock.set("2026-12-15T09:00+01:00");
    await approveAnnasWeek(W49);
    const annasTuesday = await insertWorkDay(
      db,
      team.anna.id,
      "2026-12-01T08:00+01:00",
      "2026-12-01T12:00+01:00",
    );
    await insertEntry(
      db,
      annasTuesday,
      GENERAL,
      "2026-12-01T08:00+01:00",
      "2026-12-01T12:00+01:00",
    );
    const annasOpenMonday = await insertWorkDay(
      db,
      team.anna.id,
      "2026-12-07T08:00+01:00",
      "2026-12-07T12:00+01:00",
    );
    await insertEntry(
      db,
      annasOpenMonday,
      GENERAL,
      "2026-12-07T08:00+01:00",
      "2026-12-07T12:00+01:00",
    );
    await insertTimesheet(db, team.piotr.id, W49, { status: "submitted" });
    const piotrsTuesday = await insertWorkDay(
      db,
      team.piotr.id,
      "2026-12-01T08:00+01:00",
      "2026-12-01T12:00+01:00",
    );
    await insertEntry(
      db,
      piotrsTuesday,
      GENERAL,
      "2026-12-01T08:00+01:00",
      "2026-12-01T12:00+01:00",
    );

    const { rows } = await exportMonth("2026-12");

    expect(rows).toEqual([["Anna", "2026-12-01", "General", "08:00", "12:00", "0:00", "4:00"]]);
  });

  it("O-7 R-4.10.4 exports only the days of the chosen month from 2026-W53, which spans two years", async () => {
    clock.set("2027-01-05T09:00+01:00");
    await approveAnnasWeek(W53);
    const newYearsEve = await insertWorkDay(
      db,
      team.anna.id,
      "2026-12-31T08:00+01:00",
      "2026-12-31T12:00+01:00",
    );
    await insertEntry(db, newYearsEve, GENERAL, "2026-12-31T08:00+01:00", "2026-12-31T12:00+01:00");
    const newYearsDay = await insertWorkDay(
      db,
      team.anna.id,
      "2027-01-01T08:00+01:00",
      "2027-01-01T10:00+01:00",
    );
    await insertEntry(db, newYearsDay, GENERAL, "2027-01-01T08:00+01:00", "2027-01-01T10:00+01:00");

    const december = await exportMonth("2026-12");
    const january = await exportMonth("2027-01");

    expect(december.rows).toEqual([
      ["Anna", "2026-12-31", "General", "08:00", "12:00", "0:00", "4:00"],
    ]);
    expect(january.rows).toEqual([
      ["Anna", "2027-01-01", "General", "08:00", "10:00", "0:00", "2:00"],
    ]);
  });

  it("O-24 R-4.4.8 O-8 puts a night shift from Sunday 31 May into Monday 1 June on the clock-in date, its week and its month", async () => {
    clock.set("2026-06-10T09:00+02:00");
    const project = await createProject(db, { name: "Harbour Bridge", memberIds: [team.anna.id] });
    await approveAnnasWeek({ isoYear: 2026, isoWeek: 22 });
    const nightShift = await insertWorkDay(
      db,
      team.anna.id,
      "2026-05-31T22:00+02:00",
      "2026-06-01T06:00+02:00",
    );
    await insertEntry(
      db,
      nightShift,
      { projectId: project.id },
      "2026-06-01T01:00+02:00",
      "2026-06-01T05:00+02:00",
    );

    const may = await exportMonth("2026-05");
    const june = await exportMonth("2026-06");

    expect(may.rows).toEqual([
      ["Anna", "2026-05-31", "Unassigned", "22:00", "01:00", "0:00", "3:00"],
      ["Anna", "2026-05-31", "Harbour Bridge", "01:00", "05:00", "0:00", "4:00"],
      ["Anna", "2026-05-31", "Unassigned", "05:00", "06:00", "0:00", "1:00"],
    ]);
    expect(june).toEqual({ header: HEADER, rows: [] });
  });

  it("R-4.10.5 R-4.10.6 shows Berlin times and 5:00 h net for an entry over the October clock change", async () => {
    clock.set("2026-11-02T09:00+01:00");
    await approveAnnasWeek(W43);
    const sunday = await insertWorkDay(
      db,
      team.anna.id,
      "2026-10-25T01:00+02:00",
      "2026-10-25T05:00+01:00",
    );
    await insertEntry(
      db,
      sunday,
      { category: "meeting" },
      "2026-10-25T01:00+02:00",
      "2026-10-25T05:00+01:00",
    );

    const { rows } = await exportMonth("2026-10");

    expect(rows).toEqual([["Anna", "2026-10-25", "Meeting", "01:00", "05:00", "0:00", "5:00"]]);
  });

  it("R-4.9.2 keeps a project name with a comma in one column", async () => {
    clock.set("2026-12-08T09:00+01:00");
    const project = await createProject(db, {
      name: "Harbour Bridge, Hall 2",
      memberIds: [team.anna.id],
    });
    await approveAnnasWeek(W49);
    const tuesday = await insertWorkDay(
      db,
      team.anna.id,
      "2026-12-01T08:00+01:00",
      "2026-12-01T12:00+01:00",
    );
    await insertEntry(
      db,
      tuesday,
      { projectId: project.id },
      "2026-12-01T08:00+01:00",
      "2026-12-01T12:00+01:00",
    );

    const { rows } = await exportMonth("2026-12");

    expect(rows).toEqual([
      ["Anna", "2026-12-01", "Harbour Bridge, Hall 2", "08:00", "12:00", "0:00", "4:00"],
    ]);
  });

  it("R-3.9 O-5 answers 403 to a manager, because only an admin exports", async () => {
    const asMaria = await sessionOf(app, team.maria.id);

    const response = await asMaria.get("/api/exports/approved-hours.csv?month=2026-11");

    expect(response.statusCode).toBe(403);
  });

  it("R-4.9.1 answers 400 VALIDATION_FAILED for a month that does not exist", async () => {
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get("/api/exports/approved-hours.csv?month=2026-13");

    expect([response.statusCode, errorCodeOf(response)]).toEqual([400, "VALIDATION_FAILED"]);
  });
});
