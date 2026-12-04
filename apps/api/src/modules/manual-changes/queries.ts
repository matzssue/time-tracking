import type { TimeSpan } from "@time-tracking/shared";
import { and, eq, gt, gte, isNull, lt, lte, or } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { toDatabaseInstant } from "../../db/instants";
import { breaks, timeEntries, workDays } from "../../db/schema";
import type { WorkDayRow } from "../../time-data/views";

export async function findWorkDayContaining(
  tx: Transaction,
  userId: string,
  span: TimeSpan,
): Promise<WorkDayRow | undefined> {
  return tx.query.workDays.findFirst({
    where: and(
      eq(workDays.userId, userId),
      lte(workDays.clockedInAt, toDatabaseInstant(span.start)),
      or(isNull(workDays.clockedOutAt), gte(workDays.clockedOutAt, toDatabaseInstant(span.end))),
    ),
  });
}

export async function hasBreakOrEntry(tx: Transaction, workDayId: string): Promise<boolean> {
  const breakCount = await tx.$count(breaks, eq(breaks.workDayId, workDayId));
  const entryCount = await tx.$count(timeEntries, eq(timeEntries.workDayId, workDayId));
  return breakCount + entryCount > 0;
}

export async function hasBreakOrEntryOutside(
  tx: Transaction,
  workDayId: string,
  span: TimeSpan,
): Promise<boolean> {
  const start = toDatabaseInstant(span.start);
  const end = toDatabaseInstant(span.end);
  const breakCount = await tx.$count(
    breaks,
    and(eq(breaks.workDayId, workDayId), or(lt(breaks.startedAt, start), gt(breaks.endedAt, end))),
  );
  const entryCount = await tx.$count(
    timeEntries,
    and(
      eq(timeEntries.workDayId, workDayId),
      or(lt(timeEntries.startedAt, start), gt(timeEntries.endedAt, end)),
    ),
  );
  return breakCount + entryCount > 0;
}
