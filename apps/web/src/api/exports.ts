import type { ApprovedHoursQuery } from "@time-tracking/shared";
import { requestFile } from "./client";

export function fetchApprovedHoursCsv({ month }: ApprovedHoursQuery): Promise<Blob> {
  const query = new URLSearchParams({ month });
  return requestFile(`/exports/approved-hours.csv?${query.toString()}`);
}
