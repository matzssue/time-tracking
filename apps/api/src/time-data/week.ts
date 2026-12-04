import { isoWeekOf, localDateOf, type IsoWeek } from "@time-tracking/shared";
import { and, eq } from "drizzle-orm";
import type { Transaction } from "../db/client";
import { fromDatabaseInstant } from "../db/instants";
import { timesheets } from "../db/schema";
import { DomainError } from "../errors";
import type { WorkDayRow } from "./views";

export function weekOfWorkDay(workDay: WorkDayRow): IsoWeek {
  return isoWeekOf(localDateOf(fromDatabaseInstant(workDay.clockedInAt)));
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
