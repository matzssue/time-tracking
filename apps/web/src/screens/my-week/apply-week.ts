import type { TimesheetWeek } from "@time-tracking/shared";

export type ApplyWeek = (request: () => Promise<TimesheetWeek>) => Promise<void>;
