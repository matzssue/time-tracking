import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { breaks, timeEntries, workDays } from "../../src/db/schema";
import { expectViolation, resetDatabase, utc } from "../support/database";
import { createEmployee, createWorkDay } from "../support/fixtures";

const db = createDatabase(loadTestDatabaseUrl());

beforeEach(async () => {
  await resetDatabase(db);
});

afterAll(async () => {
  await db.$client.end();
});

describe("work_days_no_overlap", () => {
  it("O-18 rejects a work day that overlaps a closed one", async () => {
    const employee = await createEmployee(db);
    await createWorkDay(db, employee.id, "2026-12-01T07:00Z", "2026-12-01T12:00Z");

    await expectViolation(
      db.insert(workDays).values({
        userId: employee.id,
        clockedInAt: utc("2026-12-01T11:00Z"),
        clockedOutAt: utc("2026-12-01T15:00Z"),
      }),
      "work_days_no_overlap",
    );
  });

  it("O-18 rejects a closed work day that starts after an open one, because the open one runs to infinity", async () => {
    const employee = await createEmployee(db);
    await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await expectViolation(
      db.insert(workDays).values({
        userId: employee.id,
        clockedInAt: utc("2026-12-01T13:00Z"),
        clockedOutAt: utc("2026-12-01T15:00Z"),
      }),
      "work_days_no_overlap",
    );
  });

  it("O-18 accepts a second work day that starts at the minute the first one ended", async () => {
    const employee = await createEmployee(db);
    await createWorkDay(db, employee.id, "2026-12-01T07:00Z", "2026-12-01T12:00Z");

    await createWorkDay(db, employee.id, "2026-12-01T12:00Z", "2026-12-01T15:00Z");

    expect(await db.$count(workDays)).toBe(2);
  });

  it("O-18 accepts the same times for two different users", async () => {
    const first = await createEmployee(db, "First");
    const second = await createEmployee(db, "Second");

    await createWorkDay(db, first.id, "2026-12-01T07:00Z", "2026-12-01T15:00Z");
    await createWorkDay(db, second.id, "2026-12-01T07:00Z", "2026-12-01T15:00Z");

    expect(await db.$count(workDays)).toBe(2);
  });
});

describe("breaks_no_overlap", () => {
  it("rejects a break that overlaps another break of the same user", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db.insert(breaks).values({
      userId: employee.id,
      workDayId: workDay.id,
      startedAt: utc("2026-12-01T12:00Z"),
      endedAt: utc("2026-12-01T12:30Z"),
    });

    await expectViolation(
      db.insert(breaks).values({
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T12:15Z"),
        endedAt: utc("2026-12-01T12:45Z"),
      }),
      "breaks_no_overlap",
    );
  });

  it("accepts a break that starts at the minute the previous one ended", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await db.insert(breaks).values([
      {
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T12:00Z"),
        endedAt: utc("2026-12-01T12:30Z"),
      },
      {
        userId: employee.id,
        workDayId: workDay.id,
        startedAt: utc("2026-12-01T12:30Z"),
        endedAt: utc("2026-12-01T12:45Z"),
      },
    ]);

    expect(await db.$count(breaks)).toBe(2);
  });
});

describe("time_entries_no_overlap", () => {
  it("R-4.4.6 rejects an entry that overlaps another entry of the same user", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db.insert(timeEntries).values({
      userId: employee.id,
      workDayId: workDay.id,
      category: "general",
      startedAt: utc("2026-12-01T08:00Z"),
      endedAt: utc("2026-12-01T10:00Z"),
    });

    await expectViolation(
      db.insert(timeEntries).values({
        userId: employee.id,
        workDayId: workDay.id,
        category: "meeting",
        startedAt: utc("2026-12-01T09:59Z"),
        endedAt: utc("2026-12-01T11:00Z"),
      }),
      "time_entries_no_overlap",
    );
  });

  it("R-4.4.6 accepts an entry that starts at the minute the previous one ended", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);

    await db.insert(timeEntries).values([
      {
        userId: employee.id,
        workDayId: workDay.id,
        category: "general",
        startedAt: utc("2026-12-01T08:00Z"),
        endedAt: utc("2026-12-01T10:00Z"),
      },
      {
        userId: employee.id,
        workDayId: workDay.id,
        category: "meeting",
        startedAt: utc("2026-12-01T10:00Z"),
        endedAt: utc("2026-12-01T11:00Z"),
      },
    ]);

    expect(await db.$count(timeEntries)).toBe(2);
  });

  it("O-19 accepts an entry that overlaps a break", async () => {
    const employee = await createEmployee(db);
    const workDay = await createWorkDay(db, employee.id, "2026-12-01T07:00Z", null);
    await db.insert(breaks).values({
      userId: employee.id,
      workDayId: workDay.id,
      startedAt: utc("2026-12-01T12:00Z"),
      endedAt: utc("2026-12-01T12:30Z"),
    });

    await db.insert(timeEntries).values({
      userId: employee.id,
      workDayId: workDay.id,
      category: "general",
      startedAt: utc("2026-12-01T08:00Z"),
      endedAt: utc("2026-12-01T16:00Z"),
    });

    expect(await db.$count(timeEntries)).toBe(1);
  });
});
