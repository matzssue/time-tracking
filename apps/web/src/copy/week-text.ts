import { formatDayLabel, weekDates, type IsoWeek } from "@time-tracking/shared";

export function weekTitleText(week: IsoWeek): string {
  return `Week ${String(week.isoWeek)}, ${String(week.isoYear)}`;
}

export function weekDatesText(week: IsoWeek): string {
  const dates = weekDates(week);
  const monday = dates.at(0);
  const sunday = dates.at(-1);
  if (monday === undefined || sunday === undefined) {
    return "";
  }
  return `${formatDayLabel(monday)} – ${formatDayLabel(sunday)}`;
}
