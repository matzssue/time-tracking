import { asc, eq } from "drizzle-orm";
import type { Database } from "../../src/db/client";
import { auditLog } from "../../src/db/schema";
import { utc } from "../support/database";
import type { Week } from "../timesheets/helpers";

export type AuditRecordRow = typeof auditLog.$inferSelect;

export async function insertAuditRecord(
  db: Database,
  values: {
    occurredAt: string;
    actorId: string;
    action: (typeof auditLog.$inferInsert)["action"];
    entityId: string;
    subjectUserId: string;
    week: Week | null;
    oldValue?: unknown;
    newValue?: unknown;
    reason?: string;
  },
): Promise<number> {
  const [row] = await db
    .insert(auditLog)
    .values({
      occurredAt: utc(values.occurredAt),
      actorId: values.actorId,
      action: values.action,
      entityId: values.entityId,
      subjectUserId: values.subjectUserId,
      isoYear: values.week?.isoYear ?? null,
      isoWeek: values.week?.isoWeek ?? null,
      oldValue: values.oldValue ?? null,
      newValue: values.newValue ?? null,
      reason: values.reason ?? null,
    })
    .returning();
  if (row === undefined) {
    throw new Error("The audit record was not inserted.");
  }
  return row.id;
}

export async function auditRecordsOf(
  db: Database,
  subjectUserId: string,
): Promise<AuditRecordRow[]> {
  return db
    .select()
    .from(auditLog)
    .where(eq(auditLog.subjectUserId, subjectUserId))
    .orderBy(asc(auditLog.id));
}
