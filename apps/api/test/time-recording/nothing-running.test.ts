import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../support/app";
import { resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import {
  BREAK_END,
  BREAK_START,
  CLOCK_IN,
  CLOCK_OUT,
  errorCodeOf,
  rowCounts,
  sessionOf,
  TIMER_STOP,
  type Session,
} from "./helpers";

const { app, db, clock } = await createTestApp();

let asAnna: Session;

beforeEach(async () => {
  await resetApiTest({ db, clock });
  const team = await createTeam(db);
  asAnna = await sessionOf(app, team.anna.id);
});

afterAll(async () => {
  await app.close();
});

describe("without an open work day", () => {
  it.each([
    { id: "R-4.1.6", url: CLOCK_OUT },
    { id: "R-4.3.1", url: BREAK_START },
  ])("$id returns 409 NOT_CLOCKED_IN on POST $url and writes nothing", async ({ url }) => {
    const response = await asAnna.post(url);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe("NOT_CLOCKED_IN");
    expect(await rowCounts(db)).toEqual({ workDays: 0, timeEntries: 0, breaks: 0, auditLog: 0 });
  });
});

describe("while clocked in", () => {
  beforeEach(async () => {
    await asAnna.post(CLOCK_IN);
  });

  it.each([
    { id: "R-4.2.2", url: TIMER_STOP, code: "NO_RUNNING_TIMER" },
    { id: "R-4.3.2", url: BREAK_END, code: "NO_RUNNING_BREAK" },
  ])("$id returns 409 $code on POST $url and writes nothing", async ({ url, code }) => {
    const response = await asAnna.post(url);

    expect(response.statusCode).toBe(409);
    expect(errorCodeOf(response)).toBe(code);
    expect(await rowCounts(db)).toEqual({ workDays: 1, timeEntries: 0, breaks: 0, auditLog: 1 });
  });
});
