import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { timesheets } from "../../src/db/schema";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createProject, createTeam, createUser, createWorkModel } from "../support/fixtures";
import {
  errorCodeOf,
  FULL_TIME,
  insertAudit,
  insertBreak,
  insertEntry,
  insertWorkDay,
  iso,
  sessionOf,
  W43,
  W48,
  W49,
  W53,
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

async function getWeek(
  actorId: string,
  ownerId: string,
  week: { isoYear: number; isoWeek: number },
): Promise<TimesheetWeek> {
  const session = await sessionOf(app, actorId);
  const response = await session.get(weekUrl(ownerId, week));
  expect(response.statusCode).toBe(200);
  return response.json<TimesheetWeek>();
}

async function giveAnnaFullTime(validFrom = "2026-01-01"): Promise<void> {
  await createWorkModel(db, { userId: team.anna.id, validFrom, ...FULL_TIME });
}

async function recordAnnasWeek49(): Promise<{
  projectId: string;
  monday: { workDayId: string; breakId: string; projectEntryId: string; generalEntryId: string };
}> {
  const project = await createProject(db, { name: "Harbour Bridge", memberIds: [team.anna.id] });
  const booking = { projectId: project.id };
  await giveAnnaFullTime();

  const nightShift = await insertWorkDay(
    db,
    team.anna.id,
    "2026-11-29T22:00+01:00",
    "2026-11-30T06:00+01:00",
  );
  await insertEntry(db, nightShift, booking, "2026-11-30T01:00+01:00", "2026-11-30T05:00+01:00");

  const monday = await insertWorkDay(
    db,
    team.anna.id,
    "2026-11-30T07:00+01:00",
    "2026-11-30T16:00+01:00",
  );
  const breakId = await insertBreak(db, monday, "2026-11-30T12:00+01:00", "2026-11-30T12:30+01:00");
  const projectEntryId = await insertEntry(
    db,
    monday,
    booking,
    "2026-11-30T08:00+01:00",
    "2026-11-30T14:00+01:00",
  );
  const generalEntryId = await insertEntry(
    db,
    monday,
    { category: "general" },
    "2026-11-30T14:00+01:00",
    "2026-11-30T15:00+01:00",
  );

  await insertWorkDay(db, team.anna.id, "2026-12-01T07:00+01:00", "2026-12-01T11:00+01:00");
  const tuesdayAfternoon = await insertWorkDay(
    db,
    team.anna.id,
    "2026-12-01T12:00+01:00",
    "2026-12-01T14:00+01:00",
  );
  await insertEntry(
    db,
    tuesdayAfternoon,
    booking,
    "2026-12-01T12:00+01:00",
    "2026-12-01T13:00+01:00",
  );

  return {
    projectId: project.id,
    monday: { workDayId: monday.id, breakId, projectEntryId, generalEntryId },
  };
}

describe("GET /api/timesheets/:userId/:isoYear/:isoWeek", () => {
  it("R-4.5.10 shows a week without a timesheet as open, with seven empty days, and writes nothing", async () => {
    await giveAnnaFullTime();

    const week = await getWeek(team.anna.id, team.anna.id, W49);

    const dates = [
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ];
    const dailyTargets = [480, 480, 480, 480, 480, 0, 0];
    expect(week).toEqual({
      userId: team.anna.id,
      isoYear: 2026,
      isoWeek: 49,
      status: "open",
      submittedAt: null,
      decidedAt: null,
      rejectionComment: null,
      days: dates.map((date, index) => ({
        date,
        workDays: [],
        netMinutes: 0,
        targetMinutes: dailyTargets[index],
      })),
      totalsByProject: [],
      projects: [],
      unassignedMinutes: 0,
      targetMinutes: 2400,
      actualMinutes: 0,
      differenceMinutes: -2400,
      manualChanges: [],
    });
    expect(await db.$count(timesheets)).toBe(0);
  });

  it("R-4.5.2 O-18 O-24 O-3 shows per-day totals, two work days on one date with their Unassigned stretches, and leaves the night shift on Sunday of the week before", async () => {
    const { monday } = await recordAnnasWeek49();

    const week = await getWeek(team.anna.id, team.anna.id, W49);

    expect(week.days.map((day) => [day.date, day.netMinutes, day.targetMinutes])).toEqual([
      ["2026-11-30", 510, 480],
      ["2026-12-01", 360, 480],
      ["2026-12-02", 0, 480],
      ["2026-12-03", 0, 480],
      ["2026-12-04", 0, 480],
      ["2026-12-05", 0, 0],
      ["2026-12-06", 0, 0],
    ]);
    expect(week.days[0]?.workDays).toEqual([
      {
        workDay: {
          id: monday.workDayId,
          clockedInAt: iso("2026-11-30T07:00+01:00"),
          clockedOutAt: iso("2026-11-30T16:00+01:00"),
        },
        breaks: [
          {
            id: monday.breakId,
            workDayId: monday.workDayId,
            startedAt: iso("2026-11-30T12:00+01:00"),
            endedAt: iso("2026-11-30T12:30+01:00"),
          },
        ],
        entries: [
          expect.objectContaining({ id: monday.projectEntryId, category: null }),
          expect.objectContaining({
            id: monday.generalEntryId,
            projectId: null,
            category: "general",
          }),
        ],
        unassignedStretches: [
          {
            startedAt: iso("2026-11-30T07:00+01:00"),
            endedAt: iso("2026-11-30T08:00+01:00"),
            minutes: 60,
          },
          {
            startedAt: iso("2026-11-30T15:00+01:00"),
            endedAt: iso("2026-11-30T16:00+01:00"),
            minutes: 60,
          },
        ],
      },
    ]);
    expect(week.days[1]?.workDays.map((item) => item.workDay.clockedInAt)).toEqual([
      iso("2026-12-01T07:00+01:00"),
      iso("2026-12-01T12:00+01:00"),
    ]);
  });

  it("R-4.5.3 R-4.5.5 O-19 O-3 R-4.2.10 totals entries net of breaks per project and category, the rest as Unassigned, and the difference to the target", async () => {
    const { projectId } = await recordAnnasWeek49();

    const week = await getWeek(team.anna.id, team.anna.id, W49);

    expect(week.totalsByProject).toHaveLength(2);
    expect(week.totalsByProject).toEqual(
      expect.arrayContaining([
        { projectId, category: null, minutes: 390 },
        { projectId: null, category: "general", minutes: 60 },
      ]),
    );
    expect(week).toMatchObject({
      unassignedMinutes: 420,
      actualMinutes: 870,
      targetMinutes: 2400,
      differenceMinutes: -1530,
    });
  });

  it("R-3.4 names the week's projects for the owner's manager, who is not a member of them", async () => {
    const { projectId } = await recordAnnasWeek49();

    const week = await getWeek(team.maria.id, team.anna.id, W49);

    expect(week.projects).toEqual([{ id: projectId, name: "Harbour Bridge" }]);
  });

  it("R-4.8.2 names a project that only a manual change of the week refers to", async () => {
    const kita = await createProject(db, { name: "Kita Sonnenschein" });
    await insertAudit(db, {
      occurredAt: "2026-12-01T17:00+01:00",
      actorId: team.anna.id,
      action: "time_entry.deleted",
      entityId: "33333333-3333-4333-8333-333333333333",
      subjectUserId: team.anna.id,
      week: W49,
      oldValue: { projectId: kita.id },
      reason: "Booked on the wrong day",
    });

    const week = await getWeek(team.maria.id, team.anna.id, W49);

    expect(week.projects).toEqual([{ id: kita.id, name: "Kita Sonnenschein" }]);
  });

  it("O-24 counts a night shift and its after-midnight entry on Sunday in 2026-W48", async () => {
    const { projectId } = await recordAnnasWeek49();

    const week = await getWeek(team.anna.id, team.anna.id, W48);

    expect(week.days[6]).toMatchObject({ date: "2026-11-29", netMinutes: 480 });
    expect(week.totalsByProject).toEqual([{ projectId, category: null, minutes: 240 }]);
    expect(week).toMatchObject({ unassignedMinutes: 240, actualMinutes: 480 });
  });

  it("R-4.3.7 R-4.5.5 counts an open work day up to now in the actual minutes", async () => {
    await giveAnnaFullTime();
    await insertWorkDay(db, team.anna.id, "2026-12-02T07:00+01:00", null);

    const week = await getWeek(team.anna.id, team.anna.id, W49);

    expect(week).toMatchObject({ actualMinutes: 120, differenceMinutes: -2280 });
  });

  it("O-3 shows the Unassigned stretch of an open work day as running up to now", async () => {
    await giveAnnaFullTime();
    const workDay = await insertWorkDay(db, team.anna.id, "2026-12-02T07:00+01:00", null);
    await insertEntry(
      db,
      workDay,
      { category: "general" },
      "2026-12-02T07:00+01:00",
      "2026-12-02T08:00+01:00",
    );

    const week = await getWeek(team.anna.id, team.anna.id, W49);

    expect(week.days[2]?.workDays[0]?.unassignedStretches).toEqual([
      { startedAt: iso("2026-12-02T08:00+01:00"), endedAt: null, minutes: 60 },
    ]);
    expect(week.unassignedMinutes).toBe(60);
  });

  it("R-4.5.6 R-4.5.8 O-11 takes each day's target from the work model valid on that day, and 0 before the first model", async () => {
    await giveAnnaFullTime("2026-12-01");
    await createWorkModel(db, {
      userId: team.anna.id,
      validFrom: "2026-12-03",
      weeklyMinutes: 1200,
      workingWeekdays: [1, 2, 3],
    });

    const week = await getWeek(team.anna.id, team.anna.id, W49);

    expect(week.days.map((day) => day.targetMinutes)).toEqual([0, 480, 480, 0, 0, 0, 0]);
    expect(week.targetMinutes).toBe(960);
  });

  it("R-4.10.5 R-4.10.6 counts a night shift over the October clock change as 9:00 h on Saturday of 2026-W43", async () => {
    await giveAnnaFullTime();
    await insertWorkDay(db, team.anna.id, "2026-10-24T22:00+02:00", "2026-10-25T06:00+01:00");

    const week = await getWeek(team.anna.id, team.anna.id, W43);

    expect(week.days.map((day) => [day.date, day.netMinutes])).toEqual([
      ["2026-10-19", 0],
      ["2026-10-20", 0],
      ["2026-10-21", 0],
      ["2026-10-22", 0],
      ["2026-10-23", 0],
      ["2026-10-24", 540],
      ["2026-10-25", 0],
    ]);
    expect(week).toMatchObject({ actualMinutes: 540, targetMinutes: 2400 });
  });

  it("R-4.10.4 shows 2026-W53 from 2026-12-28 to 2027-01-03 with New Year's Day, and answers 400 INVALID_WEEK for 2027-W53 and week 0", async () => {
    clock.set("2027-01-05T09:00+01:00");
    await giveAnnaFullTime();
    await insertWorkDay(db, team.anna.id, "2026-12-31T08:00+01:00", "2026-12-31T12:00+01:00");
    await insertWorkDay(db, team.anna.id, "2027-01-01T08:00+01:00", "2027-01-01T10:00+01:00");

    const week = await getWeek(team.anna.id, team.anna.id, W53);
    const nextWeek = await getWeek(team.anna.id, team.anna.id, { isoYear: 2027, isoWeek: 1 });

    expect(week.days.map((day) => [day.date, day.netMinutes])).toEqual([
      ["2026-12-28", 0],
      ["2026-12-29", 0],
      ["2026-12-30", 0],
      ["2026-12-31", 240],
      ["2027-01-01", 120],
      ["2027-01-02", 0],
      ["2027-01-03", 0],
    ]);
    expect(week.actualMinutes).toBe(360);
    expect(nextWeek.days[0]?.date).toBe("2027-01-04");
    expect(nextWeek.actualMinutes).toBe(0);

    const asAnna = await sessionOf(app, team.anna.id);
    const week53Of2027 = await asAnna.get(weekUrl(team.anna.id, { isoYear: 2027, isoWeek: 53 }));
    const week0 = await asAnna.get(weekUrl(team.anna.id, { isoYear: 2026, isoWeek: 0 }));
    expect([week53Of2027.statusCode, errorCodeOf(week53Of2027)]).toEqual([400, "INVALID_WEEK"]);
    expect([week0.statusCode, errorCodeOf(week0)]).toEqual([400, "INVALID_WEEK"]);
  });

  it("O-4 R-4.7.3 R-4.4.10 shows the owner's manager the manual changes of this user and week with actor and reason, oldest first", async () => {
    const { monday } = await recordAnnasWeek49();
    const createdId = await insertAudit(db, {
      occurredAt: "2026-12-01T17:00+01:00",
      actorId: team.anna.id,
      action: "work_day.created",
      entityId: monday.workDayId,
      subjectUserId: team.anna.id,
      week: W49,
      newValue: { clockedInAt: "2026-11-30T06:00:00.000Z" },
      reason: "Forgot to clock in",
    });
    await insertAudit(db, {
      occurredAt: "2026-12-01T17:01+01:00",
      actorId: team.anna.id,
      action: "work_day.clocked_in",
      entityId: monday.workDayId,
      subjectUserId: team.anna.id,
      week: W49,
    });
    const updatedId = await insertAudit(db, {
      occurredAt: "2026-12-01T17:02+01:00",
      actorId: team.anna.id,
      action: "time_entry.updated",
      entityId: monday.projectEntryId,
      subjectUserId: team.anna.id,
      week: W49,
      oldValue: { category: "meeting" },
      newValue: { category: "general" },
      reason: "Wrong category",
    });
    await insertAudit(db, {
      occurredAt: "2026-12-01T17:03+01:00",
      actorId: team.anna.id,
      action: "time_entry.created",
      entityId: monday.projectEntryId,
      subjectUserId: team.anna.id,
      week: W48,
      reason: "Another week",
    });
    await insertAudit(db, {
      occurredAt: "2026-12-01T17:04+01:00",
      actorId: team.piotr.id,
      action: "work_day.created",
      entityId: monday.workDayId,
      subjectUserId: team.piotr.id,
      week: W49,
      reason: "Another user",
    });

    const week = await getWeek(team.maria.id, team.anna.id, W49);

    expect(week.manualChanges).toEqual([
      {
        id: createdId,
        occurredAt: iso("2026-12-01T17:00+01:00"),
        actor: { id: team.anna.id, name: "Anna" },
        action: "work_day.created",
        entityId: monday.workDayId,
        week: W49,
        oldValue: null,
        newValue: { clockedInAt: "2026-11-30T06:00:00.000Z" },
        reason: "Forgot to clock in",
      },
      {
        id: updatedId,
        occurredAt: iso("2026-12-01T17:02+01:00"),
        actor: { id: team.anna.id, name: "Anna" },
        action: "time_entry.updated",
        entityId: monday.projectEntryId,
        week: W49,
        oldValue: { category: "meeting" },
        newValue: { category: "general" },
        reason: "Wrong category",
      },
    ]);
  });

  it.each([
    { id: "R-4.7.4", actor: "ola", who: "an admin", expected: 200 },
    { id: "R-4.7.2", actor: "piotr", who: "another employee", expected: 404 },
    { id: "R-4.7.6", actor: "tomasz", who: "the manager of another team", expected: 404 },
  ] as const)("$id $who reading Anna's week gets $expected", async ({ actor, expected }) => {
    const session = await sessionOf(app, team[actor].id);

    const response = await session.get(weekUrl(team.anna.id, W49));

    expect(response.statusCode).toBe(expected);
  });

  it("O-14 answers 404 for the week of an admin, who records no time", async () => {
    const kasia = await createUser(db, { name: "Kasia", role: "admin" });
    const asOla = await sessionOf(app, team.ola.id);

    const response = await asOla.get(weekUrl(kasia.id, W49));

    expect(response.statusCode).toBe(404);
  });
});
