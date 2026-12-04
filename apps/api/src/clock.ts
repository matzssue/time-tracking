import { Temporal } from "@time-tracking/shared";

export type Clock = {
  now(): Temporal.Instant;
};

export const systemClock: Clock = {
  now: () => Temporal.Now.instant(),
};
