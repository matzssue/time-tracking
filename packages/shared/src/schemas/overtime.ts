import { z } from "zod";
import { reasonSchema } from "./reason";

export const overtimeParamsSchema = z.object({ userId: z.uuid() });

export type OvertimeParams = z.infer<typeof overtimeParamsSchema>;

export const overtimeCorrectionRequestSchema = z.object({
  minutes: z.int32().refine((minutes) => minutes !== 0, "A correction cannot be zero minutes."),
  reason: reasonSchema,
});

export type OvertimeCorrectionRequest = z.infer<typeof overtimeCorrectionRequestSchema>;

export const overtimeCorrectionSchema = z.object({
  id: z.uuid(),
  minutes: z.int(),
  reason: z.string(),
  bookedAt: z.iso.datetime(),
  bookedBy: z.object({ id: z.uuid(), name: z.string() }),
});

export type OvertimeCorrection = z.infer<typeof overtimeCorrectionSchema>;

export const approvedWeekTotalsSchema = z.object({
  isoYear: z.int(),
  isoWeek: z.int(),
  targetMinutes: z.int().nonnegative(),
  actualMinutes: z.int().nonnegative(),
  differenceMinutes: z.int(),
});

export type ApprovedWeekTotals = z.infer<typeof approvedWeekTotalsSchema>;

export const overtimeAccountSchema = z.object({
  userId: z.uuid(),
  balanceMinutes: z.int(),
  weeks: z.array(approvedWeekTotalsSchema),
  corrections: z.array(overtimeCorrectionSchema),
});

export type OvertimeAccount = z.infer<typeof overtimeAccountSchema>;
