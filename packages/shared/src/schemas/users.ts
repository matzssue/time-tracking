import { z } from "zod";
import { USER_ROLES } from "../value-lists";

export const userSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  role: z.enum(USER_ROLES),
  managerId: z.uuid().nullable(),
});

export type User = z.infer<typeof userSchema>;

export const teamResponseSchema = z.array(userSchema);

export type TeamResponse = z.infer<typeof teamResponseSchema>;
