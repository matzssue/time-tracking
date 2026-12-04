import { z } from "zod";

export const reasonSchema = z.string().trim().min(1).max(500);
