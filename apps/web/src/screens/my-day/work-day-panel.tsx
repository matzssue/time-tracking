import type { Temporal, Today } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { clockIn, clockOut } from "../../api/time-recording";
import { ActionError } from "../../components/action-error/action-error";
import { Button } from "../../components/button/button";
import { durationText, sinceText } from "../../copy/time-text";
import { useAction } from "../../hooks/use-action";
import type { ApplyToday } from "./apply-today";
import "./work-day-panel.scss";

type WorkDayPanelProps = {
  today: Today;
  netMinutes: number;
  now: Temporal.Instant;
  applyToday: ApplyToday;
};

function statusText(today: Today, now: Temporal.Instant): string {
  if (today.runningBreak !== null) {
    return `On break since ${sinceText(today.runningBreak.startedAt, now)}`;
  }
  if (today.workDay !== null) {
    return `Working since ${sinceText(today.workDay.clockedInAt, now)}`;
  }
  return "Not clocked in";
}

export function WorkDayPanel({
  today,
  netMinutes,
  now,
  applyToday,
}: WorkDayPanelProps): ReactElement {
  const clockAction = useAction();
  const isClockedIn = today.workDay !== null;

  function handleClock(): void {
    clockAction.run(() => applyToday(isClockedIn ? clockOut : clockIn));
  }

  return (
    <section className="work-day-panel" aria-label="Work day">
      <p className="work-day-panel__status" aria-live="polite">
        {statusText(today, now)}
      </p>
      {isClockedIn ? (
        <>
          <p className="work-day-panel__net-time">{durationText(netMinutes)}</p>
          <p className="work-day-panel__hint">Net time of this work day, breaks deducted</p>
        </>
      ) : (
        <p className="work-day-panel__hint">Clock in to start your work day.</p>
      )}
      <Button variant="primary" isFullWidth onClick={handleClock} disabled={clockAction.isPending}>
        {isClockedIn ? "Clock out" : "Clock in"}
      </Button>
      <ActionError error={clockAction.error} />
    </section>
  );
}
