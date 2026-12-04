import type { AuditAction, IsoWeek, Temporal } from "@time-tracking/shared";
import type { Transaction } from "../db/client";
import { toDatabaseInstant } from "../db/instants";
import { auditLog } from "../db/schema";

export type NewAuditRecord = {
  occurredAt: Temporal.Instant;
  actorId: string;
  subjectUserId: string;
  action: AuditAction;
  entityId: string;
  week: IsoWeek | null;
  reason: string | null;
  oldValue?: unknown;
  newValue?: unknown;
};

export async function writeAuditRecord(tx: Transaction, record: NewAuditRecord): Promise<void> {
  await tx.insert(auditLog).values({
    occurredAt: toDatabaseInstant(record.occurredAt),
    actorId: record.actorId,
    subjectUserId: record.subjectUserId,
    action: record.action,
    entityId: record.entityId,
    isoYear: record.week?.isoYear ?? null,
    isoWeek: record.week?.isoWeek ?? null,
    oldValue: record.oldValue ?? null,
    newValue: record.newValue ?? null,
    reason: record.reason,
  });
}
