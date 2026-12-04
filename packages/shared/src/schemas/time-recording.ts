import { z } from "zod";
import { ENTRY_CATEGORIES } from "../value-lists";

export const workDaySchema = z.object({
  id: z.uuid(),
  clockedInAt: z.iso.datetime(),
  clockedOutAt: z.iso.datetime().nullable(),
});

export type WorkDay = z.infer<typeof workDaySchema>;

export const breakSchema = z.object({
  id: z.uuid(),
  workDayId: z.uuid(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
});

export type Break = z.infer<typeof breakSchema>;

export const timeEntrySchema = z.object({
  id: z.uuid(),
  workDayId: z.uuid(),
  projectId: z.uuid().nullable(),
  category: z.enum(ENTRY_CATEGORIES).nullable(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
});

export type TimeEntry = z.infer<typeof timeEntrySchema>;

export const todaySchema = z.object({
  workDay: workDaySchema.nullable(),
  runningEntry: timeEntrySchema.nullable(),
  runningBreak: breakSchema.nullable(),
  netMinutes: z.int().nonnegative(),
});

export type Today = z.infer<typeof todaySchema>;

export const startTimerRequestSchema = z.union([
  z.strictObject({ projectId: z.uuid() }),
  z.strictObject({ category: z.enum(ENTRY_CATEGORIES) }),
]);

export type StartTimerRequest = z.infer<typeof startTimerRequestSchema>;
