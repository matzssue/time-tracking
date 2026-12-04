import { COMPANY_TIME_ZONE, Temporal } from "@time-tracking/shared";
import { count, eq, max } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../src/config";
import { createDatabase } from "../src/db/client";
import { auditLog, projects, timesheets, users } from "../src/db/schema";
import { seedDemoData } from "../src/db/seed";

const db = createDatabase(loadTestDatabaseUrl());

afterAll(async () => {
  await db.$client.end();
});

function berlin(localDateTime: string): Temporal.Instant {
  return Temporal.PlainDateTime.from(localDateTime)
    .toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "reject" })
    .toInstant();
}

describe("seedDemoData", () => {
  it.each([
    { moment: "a Monday just after midnight", now: "2026-12-07T00:30" },
    { moment: "a day when last week is 2026-W53", now: "2027-01-05T10:00" },
  ])(
    "seeds on $moment and records nothing after now",
    async ({ now }) => {
      const seededAt = berlin(now);

      await seedDemoData(db, seededAt);

      const [result] = await db.select({ latest: max(auditLog.occurredAt) }).from(auditLog);
      const latest = result?.latest;
      expect(latest).toBeInstanceOf(Date);
      expect(latest?.getTime()).toBeLessThanOrEqual(seededAt.epochMilliseconds);
    },
    60_000,
  );

  it("seeds the people, projects and weeks the task asks for", async () => {
    await seedDemoData(db, berlin("2026-12-04T12:00"));

    const roles = await db
      .select({ role: users.role, people: count() })
      .from(users)
      .groupBy(users.role)
      .orderBy(users.role);
    expect(roles).toEqual([
      { role: "admin", people: 1 },
      { role: "employee", people: 6 },
      { role: "manager", people: 2 },
    ]);
    expect(await db.$count(projects)).toBe(4);
    expect(await db.$count(timesheets, eq(timesheets.status, "submitted"))).toBeGreaterThan(0);
    expect(await db.$count(timesheets, eq(timesheets.status, "approved"))).toBeGreaterThan(0);
  }, 60_000);
});
