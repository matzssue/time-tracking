import type { IsoWeek, TimesheetWeek } from "@time-tracking/shared";
import { useCallback, useEffect, useRef, type ReactElement, type ReactNode } from "react";
import { fetchWeek } from "../../api/timesheets";
import { EntryHistory } from "../../components/entry-history/entry-history";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";
import { weekHash } from "../../navigation/route";
import type { ApplyWeek } from "./apply-week";
import { EditableWeekDays } from "./editable-week-days";
import { ManualChanges } from "./manual-changes";
import { MyOvertime } from "./my-overtime";
import { RejectionNotice } from "./rejection-notice";
import { SubmitPanel } from "./submit-panel";
import { TodayJump } from "./today-jump";
import { WeekDay } from "./week-day";
import { WeekHeader } from "./week-header";
import { WeekTotals } from "./week-totals";
import "./my-week-screen.scss";

type MyWeekScreenProps = {
  userId: string;
  week: IsoWeek;
};

function hasRecordedTime(timesheet: TimesheetWeek): boolean {
  return timesheet.days.some((day) => day.workDays.length > 0);
}

function showsDays(timesheet: TimesheetWeek): boolean {
  return timesheet.status === "open" || hasRecordedTime(timesheet);
}

function hasRejectionToShow(timesheet: TimesheetWeek): boolean {
  return timesheet.status === "rejected" || timesheet.rejectionComment !== null;
}

export function MyWeekScreen({ userId, week }: MyWeekScreenProps): ReactElement {
  const { isoYear, isoWeek } = week;
  const loadTimesheet = useCallback(
    () => fetchWeek(userId, { isoYear, isoWeek }),
    [userId, isoYear, isoWeek],
  );
  const timesheetData = useRemoteData(loadTimesheet);
  const requestedWeek = useRef({ userId, isoYear, isoWeek });
  useEffect(() => {
    requestedWeek.current = { userId, isoYear, isoWeek };
  }, [userId, isoYear, isoWeek]);

  if (timesheetData.state.status === "loading") {
    return (
      <div className="my-week-screen">
        <WeekHeader week={week} status={null} />
        <Skeleton shapes={["block", "block", "block"]} />
      </div>
    );
  }
  if (timesheetData.state.status === "error") {
    return (
      <div className="my-week-screen">
        <WeekHeader week={week} status={null} />
        <ErrorPanel
          title="This week could not be loaded."
          error={timesheetData.state.error}
          onRetry={timesheetData.retry}
        />
      </div>
    );
  }

  const timesheet = timesheetData.state.data;
  const showTimesheet = timesheetData.show;
  // The user may have moved to another week while the request ran. Its answer then stays unseen.
  const applyWeek: ApplyWeek = async (request) => {
    const answer = await request();
    const current = requestedWeek.current;
    if (
      answer.userId === current.userId &&
      answer.isoYear === current.isoYear &&
      answer.isoWeek === current.isoWeek
    ) {
      showTimesheet(answer);
    }
  };

  function renderDays(): ReactNode {
    // R-4.4.1 to R-4.4.4: the owner changes their time only while the week is open.
    if (timesheet.status === "open") {
      return <EditableWeekDays timesheet={timesheet} onChanged={timesheetData.refresh} />;
    }
    if (!showsDays(timesheet)) {
      return (
        <p className="my-week-screen__empty">
          No time recorded this week. Clock in on My day to record your time.
        </p>
      );
    }
    return timesheet.days.map((day) => (
      <WeekDay key={day.date} day={day} projects={timesheet.projects} />
    ));
  }

  const weekClassName = timesheetData.isUpdating
    ? "my-week-screen__week my-week-screen__week--updating"
    : "my-week-screen__week";

  // The week part is keyed on the shown week, so open dialogs and action errors do not carry over
  // to the next week. The overtime account and the history are the same for every week and stay
  // mounted.
  return (
    <div className="my-week-screen">
      <div key={weekHash(timesheet)} className={weekClassName} aria-busy={timesheetData.isUpdating}>
        <WeekHeader week={timesheet} status={timesheet.status} />
        {hasRejectionToShow(timesheet) && (
          <RejectionNotice timesheet={timesheet} applyWeek={applyWeek} />
        )}
        <section className="my-week-screen__days" aria-labelledby="my-week-days-title">
          <header className="my-week-screen__days-header">
            <h2 className="my-week-screen__days-title" id="my-week-days-title">
              Days
            </h2>
            {showsDays(timesheet) && <TodayJump week={timesheet} />}
          </header>
          {renderDays()}
        </section>
        <WeekTotals timesheet={timesheet} />
        <ManualChanges changes={timesheet.manualChanges} projects={timesheet.projects} />
        <SubmitPanel timesheet={timesheet} applyWeek={applyWeek} />
      </div>
      <MyOvertime userId={userId} />
      <EntryHistory userId={userId} revision={timesheet.manualChanges.length} />
    </div>
  );
}
