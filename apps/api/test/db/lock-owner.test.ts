import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { lockOwner } from "../../src/db/lock-owner";
import { workDays } from "../../src/db/schema";
import { DomainError } from "../../src/errors";
import { countConnectionsWaitingForALock, resetDatabase, utc } from "../support/database";
import { createEmployee } from "../support/fixtures";

const db = createDatabase(loadTestDatabaseUrl());

beforeEach(async () => {
  await resetDatabase(db);
});

afterAll(async () => {
  await db.$client.end();
});

describe("lockOwner", () => {
  it("makes a second transaction on the same owner wait until the first one ends", async () => {
    const employee = await createEmployee(db);
    let isFirstHoldingTheLock = false;
    let isSecondHoldingTheLock = false;
    let endFirstTransaction = (): void => undefined;
    const firstMayEnd = new Promise<void>((resolve) => {
      endFirstTransaction = resolve;
    });

    const first = db.transaction(async (tx) => {
      await lockOwner(tx, employee.id);
      isFirstHoldingTheLock = true;
      await firstMayEnd;
    });
    await expect.poll(() => isFirstHoldingTheLock).toBe(true);

    const second = db.transaction(async (tx) => {
      await lockOwner(tx, employee.id);
      isSecondHoldingTheLock = true;
    });
    try {
      await expect.poll(() => countConnectionsWaitingForALock(db)).toBe(1);
      expect(isSecondHoldingTheLock).toBe(false);
    } finally {
      endFirstTransaction();
      await Promise.all([first, second]);
    }

    expect(isSecondHoldingTheLock).toBe(true);
  });

  it("does not block another transaction that inserts a row referencing the locked owner", async () => {
    const employee = await createEmployee(db);
    const otherConnection = await db.$client.connect();
    const other = drizzle({ client: otherConnection, casing: "snake_case" });

    try {
      await otherConnection.query("set lock_timeout = '2s'");
      await db.transaction(async (tx) => {
        await lockOwner(tx, employee.id);
        await other
          .insert(workDays)
          .values({ userId: employee.id, clockedInAt: utc("2026-12-01T07:00Z") });
      });
    } finally {
      await otherConnection.query("reset lock_timeout");
      otherConnection.release();
    }

    expect(await db.$count(workDays)).toBe(1);
  });

  it("throws NOT_FOUND for an owner that does not exist", async () => {
    const lockUnknownOwner = db.transaction(async (tx) => {
      await lockOwner(tx, randomUUID());
    });

    await expect(lockUnknownOwner).rejects.toThrow(DomainError);
    await expect(lockUnknownOwner).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
