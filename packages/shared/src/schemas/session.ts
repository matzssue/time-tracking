import { z } from "zod";
import { userSchema } from "./users";

export const loginUserSchema = userSchema.pick({ id: true, name: true, role: true });

export type LoginUser = z.infer<typeof loginUserSchema>;

export const loginUsersResponseSchema = z.array(loginUserSchema);

export type LoginUsersResponse = z.infer<typeof loginUsersResponseSchema>;

export const loginRequestSchema = z.object({
  userId: z.uuid(),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
