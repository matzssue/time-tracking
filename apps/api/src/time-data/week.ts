import { isoWeekOf, localDateOf, type IsoWeek, type Temporal } from "@time-tracking/shared";
import { and, eq } from "drizzle-orm";
import type { Transaction } from "../db/client";
import { fromDatabaseInstant } from "../db/instants";
import { timesheets } from "../db/schema";
import { DomainError } from "../errors";
import type { WorkDayRow } from "./views";

export function weekOfInstant(instant: Temporal.Instant): IsoWeek {
  return isoWeekOf(localDateOf(instant));
}

export function weekOfWorkDay(workDay: WorkDayRow): IsoWeek {
  return weekOfInstant(fromDatabaseInstant(workDay.clockedInAt));
}

export function isSameWeek(first: IsoWeek, second: IsoWeek): boolean {
  return first.isoYear === second.isoYear && first.isoWeek === second.isoWeek;
}

export async function ensureWeekIsOpen(
  tx: Transaction,
  ownerId: string,
  week: IsoWeek,
): Promise<void> {
  const timesheet = await tx.query.timesheets.findFirst({
    columns: { status: true },
    where: and(
      eq(timesheets.userId, ownerId),
      eq(timesheets.isoYear, week.isoYear),
      eq(timesheets.isoWeek, week.isoWeek),
    ),
  });
  if (timesheet !== undefined && timesheet.status !== "open") {
    throw new DomainError("WEEK_LOCKED");
  }
}
