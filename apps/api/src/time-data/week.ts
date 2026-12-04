import { isoWeekOf, localDateOf, type IsoWeek, type Temporal } from "@time-tracking/shared";
import { and, eq } from "drizzle-orm";
import type { Transaction } from "../db/client";
import { fromDatabaseInstant } from "../db/instants";
import { timesheets } from "../db/schema";
import { DomainError } from "../errors";
import type { WorkDayRow } from "./views";

export type TimesheetRow = typeof timesheets.$inferSelect;

export function weekOfInstant(instant: Temporal.Instant): IsoWeek {
  return isoWeekOf(localDateOf(instant));
}

export function weekOfWorkDay(workDay: WorkDayRow): IsoWeek {
  return weekOfInstant(fromDatabaseInstant(workDay.clockedInAt));
}

// O-24: a work day and everything in it belong to the Berlin date of its clock-in.
export function dateOfWorkDay(workDay: WorkDayRow): Temporal.PlainDate {
  return localDateOf(fromDatabaseInstant(workDay.clockedInAt));
}

export function isSameWeek(first: IsoWeek, second: IsoWeek): boolean {
  return first.isoYear === second.isoYear && first.isoWeek === second.isoWeek;
}

export async function findTimesheet(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<TimesheetRow | undefined> {
  return tx.query.timesheets.findFirst({
    where: and(
      eq(timesheets.userId, ownerId),
      eq(timesheets.isoYear, week.isoYear),
      eq(timesheets.isoWeek, week.isoWeek),
    ),
  });
}

export async function ensureWeekIsOpen(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<void> {
  const timesheet = await findTimesheet(tx, ownerId, week);
  if (timesheet !== undefined && timesheet.status !== "open") {
    throw new DomainError("WEEK_LOCKED");
  }
}
