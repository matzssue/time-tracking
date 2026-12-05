import { z } from "zod";
import { ENTRY_CATEGORIES, TIMESHEET_STATUSES } from "../value-lists";
import { projectSchema } from "./projects";
import { reasonSchema } from "./reason";
import { breakSchema, timeEntrySchema, workDaySchema } from "./time-recording";

export const weekParamsSchema = z.object({
  userId: z.uuid(),
  isoYear: z.coerce.number().int().min(1).max(9999),
  isoWeek: z.coerce.number().int(),
});

export type WeekParams = z.infer<typeof weekParamsSchema>;

export const rejectWeekRequestSchema = z.object({
  comment: reasonSchema,
});

export type RejectWeekRequest = z.infer<typeof rejectWeekRequestSchema>;

export const reopenWeekRequestSchema = z.object({
  reason: reasonSchema,
});

export type ReopenWeekRequest = z.infer<typeof reopenWeekRequestSchema>;

// O-3: a stretch of a work day that no entry covers. `endedAt` is null while it runs up to now
// in an open work day, and `minutes` is its net time without the breaks inside it.
export const unassignedStretchSchema = z.object({
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
  minutes: z.int().positive(),
});

export type UnassignedStretch = z.infer<typeof unassignedStretchSchema>;

export const weekDaySchema = z.object({
  date: z.iso.date(),
  workDays: z.array(
    z.object({
      workDay: workDaySchema,
      breaks: z.array(breakSchema),
      entries: z.array(timeEntrySchema),
      unassignedStretches: z.array(unassignedStretchSchema),
    }),
  ),
  netMinutes: z.int().nonnegative(),
  targetMinutes: z.int().nonnegative(),
});

export type WeekDay = z.infer<typeof weekDaySchema>;

export const auditRecordSchema = z.object({
  id: z.int(),
  occurredAt: z.iso.datetime(),
  actor: z.object({ id: z.uuid(), name: z.string() }),
  action: z.string(),
  entityId: z.uuid(),
  week: z.object({ isoYear: z.int(), isoWeek: z.int() }).nullable(),
  oldValue: z.unknown(),
  newValue: z.unknown(),
  reason: z.string().nullable(),
});

export type AuditRecord = z.infer<typeof auditRecordSchema>;

export const projectTotalSchema = z.object({
  projectId: z.uuid().nullable(),
  category: z.enum(ENTRY_CATEGORIES).nullable(),
  minutes: z.int().nonnegative(),
});

export type ProjectTotal = z.infer<typeof projectTotalSchema>;

export const timesheetWeekSchema = z.object({
  userId: z.uuid(),
  isoYear: z.int(),
  isoWeek: z.int(),
  status: z.enum(TIMESHEET_STATUSES),
  submittedAt: z.iso.datetime().nullable(),
  decidedAt: z.iso.datetime().nullable(),
  rejectionComment: z.string().nullable(),
  days: z.array(weekDaySchema).length(7),
  totalsByProject: z.array(projectTotalSchema),
  projects: z.array(projectSchema),
  unassignedMinutes: z.int().nonnegative(),
  targetMinutes: z.int().nonnegative(),
  actualMinutes: z.int().nonnegative(),
  differenceMinutes: z.int(),
  manualChanges: z.array(auditRecordSchema),
});

export type TimesheetWeek = z.infer<typeof timesheetWeekSchema>;

export const submittedWeeksQuerySchema = z.object({
  status: z.literal("submitted"),
});

export const submittedWeekSchema = z.object({
  userId: z.uuid(),
  userName: z.string(),
  isoYear: z.int(),
  isoWeek: z.int(),
  submittedAt: z.iso.datetime(),
});

export type SubmittedWeek = z.infer<typeof submittedWeekSchema>;

export const submittedWeeksResponseSchema = z.array(submittedWeekSchema);
