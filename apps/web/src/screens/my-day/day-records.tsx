import type { Temporal, TimesheetWeek } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import type { RemoteDataControls } from "../../hooks/use-remote-data";
import { WeekDay } from "../my-week/week-day";
import "./day-records.scss";

type DayRecordsProps = {
  date: Temporal.PlainDate;
  week: RemoteDataControls<TimesheetWeek>;
};

export function DayRecords({ date, week }: DayRecordsProps): ReactElement {
  function renderDay(): ReactElement | null {
    if (week.state.status === "loading") {
      return <Skeleton shapes={["block"]} />;
    }
    if (week.state.status === "error") {
      return (
        <ErrorPanel
          title="Today's records could not be loaded."
          error={week.state.error}
          onRetry={week.retry}
        />
      );
    }
    const timesheet = week.state.data;
    const day = timesheet.days.find((candidate) => candidate.date === date.toString());
    return day === undefined ? null : <WeekDay day={day} projects={timesheet.projects} />;
  }

  return (
    <section className="day-records" aria-labelledby="day-records-title">
      <h2 className="day-records__title" id="day-records-title">
        Records
      </h2>
      {renderDay()}
    </section>
  );
}
