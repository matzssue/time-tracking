import type { Break, TimeEntry, WorkDay } from "@time-tracking/shared";
import type { breaks, timeEntries, workDays } from "../db/schema";

export type WorkDayRow = typeof workDays.$inferSelect;
export type BreakRow = typeof breaks.$inferSelect;
export type TimeEntryRow = typeof timeEntries.$inferSelect;

export function isoStringOrNull(instant: Date | null): string | null {
  return instant === null ? null : instant.toISOString();
}

export function workDayView(row: WorkDayRow): WorkDay {
  return {
    id: row.id,
    clockedInAt: row.clockedInAt.toISOString(),
    clockedOutAt: isoStringOrNull(row.clockedOutAt),
  };
}

export function breakView(row: BreakRow): Break {
  return {
    id: row.id,
    workDayId: row.workDayId,
    startedAt: row.startedAt.toISOString(),
    endedAt: isoStringOrNull(row.endedAt),
  };
}

export function timeEntryView(row: TimeEntryRow): TimeEntry {
  return {
    id: row.id,
    workDayId: row.workDayId,
    projectId: row.projectId,
    category: row.category,
    startedAt: row.startedAt.toISOString(),
    endedAt: isoStringOrNull(row.endedAt),
  };
}
