import { Temporal } from "@time-tracking/shared";

export function toDatabaseInstant(instant: Temporal.Instant): Date {
  return new Date(instant.epochMilliseconds);
}

export function fromDatabaseDate(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value);
}

export function fromDatabaseInstant(date: Date): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(date.getTime());
}
