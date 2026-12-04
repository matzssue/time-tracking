import { z } from "zod";

export const approvedHoursQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the format YYYY-MM."),
});

export type ApprovedHoursQuery = z.infer<typeof approvedHoursQuerySchema>;
