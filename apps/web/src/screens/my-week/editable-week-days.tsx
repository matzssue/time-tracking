import { Temporal, isAfterToday, localDateOf, type TimesheetWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { useCurrentMinute } from "../../hooks/use-current-minute";
import { AddWorkDay } from "./add-work-day";
import { RecordActions } from "./record-actions";
import { WeekDay } from "./week-day";
import type { DateRange } from "./work-day-form";

type EditableWeekDaysProps = {
  timesheet: TimesheetWeek;
  onChanged: () => void;
};

// R-4.4.7: time in the future is refused, so in the current week the latest date is today.
function dateRangeOf(timesheet: TimesheetWeek, now: Temporal.Instant): DateRange {
  const firstDay = timesheet.days.at(0);
  const lastDay = timesheet.days.at(-1);
  if (firstDay === undefined || lastDay === undefined) {
    return { min: "", max: "" };
  }
  const isLastDayAfterToday = isAfterToday(Temporal.PlainDate.from(lastDay.date), now);
  return {
    min: firstDay.date,
    max: isLastDayAfterToday ? localDateOf(now).toString() : lastDay.date,
  };
}

// R-4.4.7: a day after today gets no "Add work day".
export function EditableWeekDays({ timesheet, onChanged }: EditableWeekDaysProps): ReactElement {
  const now = useCurrentMinute();
  const dateRange = dateRangeOf(timesheet, now);

  return (
    <>
      {timesheet.days.map((day) => (
        <WeekDay
          key={day.date}
          day={day}
          projects={timesheet.projects}
          renderRowActions={(row, records) => (
            <RecordActions
              row={row}
              workDayRecords={records}
              dateRange={dateRange}
              weekProjects={timesheet.projects}
              onChanged={onChanged}
            />
          )}
          dayActions={
            isAfterToday(Temporal.PlainDate.from(day.date), now) ? null : (
              <AddWorkDay date={day.date} dateRange={dateRange} onChanged={onChanged} />
            )
          }
        />
      ))}
    </>
  );
}
