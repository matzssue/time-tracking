import { z } from "zod";

export const projectSchema = z.object({
  id: z.uuid(),
  name: z.string(),
});

export type Project = z.infer<typeof projectSchema>;

export const projectsResponseSchema = z.array(projectSchema);

export type ProjectsResponse = z.infer<typeof projectsResponseSchema>;
