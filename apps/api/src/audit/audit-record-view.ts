import type { AuditAction, AuditRecord, IsoWeek } from "@time-tracking/shared";
import { auditLog, users } from "../db/schema";

type AuditRecordRow = {
  id: number;
  occurredAt: Date;
  actorId: string;
  actorName: string;
  action: AuditAction;
  entityId: string;
  isoYear: number | null;
  isoWeek: number | null;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
};

// Read together with an inner join of users on audit_log.actor_id.
export const auditRecordColumns = {
  id: auditLog.id,
  occurredAt: auditLog.occurredAt,
  actorId: users.id,
  actorName: users.name,
  action: auditLog.action,
  entityId: auditLog.entityId,
  isoYear: auditLog.isoYear,
  isoWeek: auditLog.isoWeek,
  oldValue: auditLog.oldValue,
  newValue: auditLog.newValue,
  reason: auditLog.reason,
};

function weekOf(row: AuditRecordRow): IsoWeek | null {
  if (row.isoYear === null || row.isoWeek === null) {
    return null;
  }
  return { isoYear: row.isoYear, isoWeek: row.isoWeek };
}

export function auditRecordView(row: AuditRecordRow): AuditRecord {
  return {
    id: row.id,
    occurredAt: row.occurredAt.toISOString(),
    actor: { id: row.actorId, name: row.actorName },
    action: row.action,
    entityId: row.entityId,
    week: weekOf(row),
    oldValue: row.oldValue,
    newValue: row.newValue,
    reason: row.reason,
  };
}
