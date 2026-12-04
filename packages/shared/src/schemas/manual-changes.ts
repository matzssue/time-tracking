import { z } from "zod";
import { ENTRY_CATEGORIES } from "../value-lists";

const reasonSchema = z.string().trim().min(1).max(500);

export const recordParamsSchema = z.object({ id: z.uuid() });

export const workDayChangeRequestSchema = z.object({
  clockedInAt: z.iso.datetime(),
  clockedOutAt: z.iso.datetime(),
  reason: reasonSchema,
});

export type WorkDayChangeRequest = z.infer<typeof workDayChangeRequestSchema>;

const timesWithReason = {
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
  reason: reasonSchema,
};

export const breakChangeRequestSchema = z.object(timesWithReason);

export type BreakChangeRequest = z.infer<typeof breakChangeRequestSchema>;

export const timeEntryChangeRequestSchema = z.union([
  z.strictObject({ ...timesWithReason, projectId: z.uuid() }),
  z.strictObject({ ...timesWithReason, category: z.enum(ENTRY_CATEGORIES) }),
]);

export type TimeEntryChangeRequest = z.infer<typeof timeEntryChangeRequestSchema>;

export const deleteRequestSchema = z.object({ reason: reasonSchema });

export type DeleteRequest = z.infer<typeof deleteRequestSchema>;
