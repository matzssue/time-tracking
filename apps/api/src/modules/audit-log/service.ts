import {
  TIME_DATA_ACTIONS,
  type AuditLogQuery,
  type AuditLogResponse,
  type User,
  type UserHistoryResponse,
} from "@time-tracking/shared";
import { and, desc, eq, inArray, lt, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { loadProjectsByIds, projectIdsOfAuditRecords } from "../../audit/audit-projects";
import { auditRecordColumns, auditRecordView } from "../../audit/audit-record-view";
import { ensureAllowed } from "../../authorization/ensure-allowed";
import { canReadFullAuditLog } from "../../authorization/policies";
import type { Database } from "../../db/client";
import { auditLog, users } from "../../db/schema";
import { ensureCanReadTimeDataOf } from "../../time-data/owner";

const subjects = alias(users, "subjects");

// Pages go backwards: newest first, and the next page starts below the last id shown.
function olderThan(query: AuditLogQuery): SQL | undefined {
  return query.before === undefined ? undefined : lt(auditLog.id, query.before);
}

export async function listAuditLog(
  db: Database,
  actor: User,
  query: AuditLogQuery,
): Promise<AuditLogResponse> {
  ensureAllowed(canReadFullAuditLog(actor));
  return db.transaction(
    async (tx) => {
      const rows = await tx
        .select({ ...auditRecordColumns, subjectId: subjects.id, subjectName: subjects.name })
        .from(auditLog)
        .innerJoin(users, eq(users.id, auditLog.actorId))
        .innerJoin(subjects, eq(subjects.id, auditLog.subjectUserId))
        .where(olderThan(query))
        .orderBy(desc(auditLog.id))
        .limit(query.limit);
      const records = rows.map((row) => ({
        ...auditRecordView(row),
        subject: { id: row.subjectId, name: row.subjectName },
      }));
      const projects = await loadProjectsByIds(tx, projectIdsOfAuditRecords(records));
      return { records, projects };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// R-4.8.15: the history covers work days, breaks and entries, not week decisions or corrections.
export async function listUserHistory(
  db: Database,
  actor: User,
  ownerId: string,
  query: AuditLogQuery,
): Promise<UserHistoryResponse> {
  return db.transaction(
    async (tx) => {
      await ensureCanReadTimeDataOf(tx, actor, ownerId);
      const rows = await tx
        .select(auditRecordColumns)
        .from(auditLog)
        .innerJoin(users, eq(users.id, auditLog.actorId))
        .where(
          and(
            eq(auditLog.subjectUserId, ownerId),
            inArray(auditLog.action, TIME_DATA_ACTIONS),
            olderThan(query),
          ),
        )
        .orderBy(desc(auditLog.id))
        .limit(query.limit);
      const records = rows.map(auditRecordView);
      const projects = await loadProjectsByIds(tx, projectIdsOfAuditRecords(records));
      return { records, projects };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
