import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lockOwner } from "../../src/db/lock-owner";
import { createTestApp } from "../support/app";
import { countConnectionsWaitingForALock, resetApiTest } from "../support/database";
import { createTeam } from "../support/fixtures";
import { insertTimesheet, sessionOf, timesheetOf, W48, weekUrl, type Team } from "./helpers";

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

describe("the owner lock on week actions", () => {
  it("R-4.5.12 makes the manager's approval wait while another transaction holds the lock on the week's owner", async () => {
    await insertTimesheet(db, team.anna.id, W48, { status: "submitted" });
    const asMaria = await sessionOf(app, team.maria.id);
    let isHoldingAnnasLock = false;
    let releaseAnnasLock = (): void => undefined;
    const annasLockMayEnd = new Promise<void>((resolve) => {
      releaseAnnasLock = resolve;
    });
    const annasChange = db.transaction(async (tx) => {
      await lockOwner(tx, team.anna.id);
      isHoldingAnnasLock = true;
      await annasLockMayEnd;
    });
    await expect.poll(() => isHoldingAnnasLock).toBe(true);

    const approval = asMaria.post(weekUrl(team.anna.id, W48, "approve"));
    try {
      await expect.poll(() => countConnectionsWaitingForALock(db)).toBe(1);
      expect(await timesheetOf(db, team.anna.id, W48)).toMatchObject({ status: "submitted" });
    } finally {
      releaseAnnasLock();
      await annasChange;
    }

    expect((await approval).statusCode).toBe(200);
  });
});
