import { Temporal, isAfterToday, type TimesheetWeek } from "@time-tracking/shared";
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

function dateRangeOf(timesheet: TimesheetWeek): DateRange {
  const firstDay = timesheet.days.at(0);
  const lastDay = timesheet.days.at(-1);
  return { min: firstDay?.date ?? "", max: lastDay?.date ?? "" };
}

// R-4.4.7: time in the future is refused, so a day after today gets no "Add work day".
export function EditableWeekDays({ timesheet, onChanged }: EditableWeekDaysProps): ReactElement {
  const now = useCurrentMinute();
  const dateRange = dateRangeOf(timesheet);

  return (
    <>
      {timesheet.days.map((day) => (
        <WeekDay
          key={day.date}
          day={day}
          projects={timesheet.projects}
          renderRowActions={(row) => (
            <RecordActions
              row={row}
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
