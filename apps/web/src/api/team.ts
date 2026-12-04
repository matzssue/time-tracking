import { teamResponseSchema, type TeamResponse } from "@time-tracking/shared";
import { requestData } from "./client";

export function fetchTeam(): Promise<TeamResponse> {
  return requestData("/team", teamResponseSchema);
}
