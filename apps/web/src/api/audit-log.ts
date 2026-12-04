import {
  auditLogResponseSchema,
  userHistoryResponseSchema,
  type AuditLogResponse,
  type UserHistoryResponse,
} from "@time-tracking/shared";
import { requestData } from "./client";

export const AUDIT_LOG_PAGE_SIZE = 50;

// `before` is the id of the last record already shown; without it the newest page comes back.
function pageQuery(before: number | null): string {
  const query = new URLSearchParams({ limit: String(AUDIT_LOG_PAGE_SIZE) });
  if (before !== null) {
    query.set("before", String(before));
  }
  return query.toString();
}

export function fetchAuditLogPage(before: number | null): Promise<AuditLogResponse> {
  return requestData(`/audit-log?${pageQuery(before)}`, auditLogResponseSchema);
}

export function fetchUserHistoryPage(
  userId: string,
  before: number | null,
): Promise<UserHistoryResponse> {
  return requestData(`/users/${userId}/history?${pageQuery(before)}`, userHistoryResponseSchema);
}
