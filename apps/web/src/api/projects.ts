import { projectsResponseSchema, type ProjectsResponse } from "@time-tracking/shared";
import { requestData } from "./client";

export function fetchProjects(): Promise<ProjectsResponse> {
  return requestData("/projects", projectsResponseSchema);
}
