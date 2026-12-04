import { z } from "zod";
import { projectSchema } from "./projects";
import { auditRecordSchema } from "./timesheets";

const AUDIT_LOG_DEFAULT_LIMIT = 50;
const AUDIT_LOG_MAX_LIMIT = 200;

export const auditLogQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(AUDIT_LOG_MAX_LIMIT).default(AUDIT_LOG_DEFAULT_LIMIT),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export const auditLogRecordSchema = auditRecordSchema.extend({
  subject: z.object({ id: z.uuid(), name: z.string() }),
});

export type AuditLogRecord = z.infer<typeof auditLogRecordSchema>;

export const auditLogResponseSchema = z.object({
  records: z.array(auditLogRecordSchema),
  projects: z.array(projectSchema),
});

export type AuditLogResponse = z.infer<typeof auditLogResponseSchema>;

export const userHistoryParamsSchema = z.object({ userId: z.uuid() });

export type UserHistoryParams = z.infer<typeof userHistoryParamsSchema>;

export const userHistoryResponseSchema = z.object({
  records: z.array(auditRecordSchema),
  projects: z.array(projectSchema),
});

export type UserHistoryResponse = z.infer<typeof userHistoryResponseSchema>;
