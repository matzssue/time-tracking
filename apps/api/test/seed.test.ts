import { COMPANY_TIME_ZONE, Temporal } from "@time-tracking/shared";
import { max } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "../src/config";
import { createDatabase } from "../src/db/client";
import { auditLog } from "../src/db/schema";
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
});
