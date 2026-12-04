import type { Today } from "@time-tracking/shared";

export type ApplyToday = (request: () => Promise<Today>) => Promise<void>;
