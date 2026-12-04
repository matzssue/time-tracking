import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../../src/config";
import { createDatabase } from "../../src/db/client";
import { auditLog } from "../../src/db/schema";
import { databaseErrorOf, resetDatabase, utc } from "../support/database";
import { createEmployee } from "../support/fixtures";

const db = createDatabase(loadTestDatabaseUrl());

const ENTITY_ID = "00000000-0000-4000-8000-0000000000aa";
const ORIGINAL_REASON = "Forgot to clock out.";

beforeEach(async () => {
  await resetDatabase(db);
  const employee = await createEmployee(db);
  await db.insert(auditLog).values({
    occurredAt: utc("2026-12-01T16:00Z"),
    actorId: employee.id,
    action: "work_day.updated",
    entityId: ENTITY_ID,
    subjectUserId: employee.id,
    isoYear: 2026,
    isoWeek: 49,
    reason: ORIGINAL_REASON,
  });
});

afterAll(async () => {
  await db.$client.end();
});

async function messageOfFailure(query: PromiseLike<unknown>): Promise<string> {
  const error = await query.then(
    () => undefined,
    (rejection: unknown) => rejection,
  );
  return databaseErrorOf(error).message;
}

describe("audit_log_append_only", () => {
  it("R-4.8.12 rejects an update of an audit record", async () => {
    const message = await messageOfFailure(db.update(auditLog).set({ reason: "Changed later." }));

    expect(message).toBe("audit_log is append-only: UPDATE is not allowed");
    expect(await db.select({ reason: auditLog.reason }).from(auditLog)).toEqual([
      { reason: ORIGINAL_REASON },
    ]);
  });

  it("R-4.8.13 rejects a delete of an audit record", async () => {
    const message = await messageOfFailure(db.delete(auditLog));

    expect(message).toBe("audit_log is append-only: DELETE is not allowed");
    expect(await db.$count(auditLog)).toBe(1);
  });

  it("lets the tests empty the table with truncate, which row triggers do not see", async () => {
    await resetDatabase(db);

    expect(await db.$count(auditLog)).toBe(0);
  });
});
