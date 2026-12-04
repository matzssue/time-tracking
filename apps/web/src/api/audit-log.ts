import { auditLogResponseSchema, type AuditLogResponse } from "@time-tracking/shared";
import { requestData } from "./client";

export const AUDIT_LOG_PAGE_SIZE = 50;

// `before` is the id of the last record already shown; without it the newest page comes back.
export function fetchAuditLogPage(before: number | null): Promise<AuditLogResponse> {
  const query = new URLSearchParams({ limit: String(AUDIT_LOG_PAGE_SIZE) });
  if (before !== null) {
    query.set("before", String(before));
  }
  return requestData(`/audit-log?${query.toString()}`, auditLogResponseSchema);
}
