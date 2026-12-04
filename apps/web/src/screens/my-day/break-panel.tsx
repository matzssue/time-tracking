import type { Today } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { endBreak, startBreak } from "../../api/time-recording";
import { ActionError } from "../../components/action-error/action-error";
import { Button } from "../../components/button/button";
import { useAction } from "../../hooks/use-action";
import type { ApplyToday } from "./apply-today";
import "./break-panel.scss";

type BreakPanelProps = {
  today: Today;
  applyToday: ApplyToday;
};

export function BreakPanel({ today, applyToday }: BreakPanelProps): ReactElement {
  const breakAction = useAction();
  const isOnBreak = today.runningBreak !== null;

  function handleBreak(): void {
    breakAction.run(() => applyToday(isOnBreak ? endBreak : startBreak));
  }

  return (
    <section className="break-panel" aria-label="Break">
      <h2 className="break-panel__title">Break</h2>
      <p className="break-panel__hint">
        {isOnBreak
          ? "Ending the break does not restart the timer."
          : "Only breaks you record here are deducted. Starting a break stops the timer."}
      </p>
      <Button isFullWidth onClick={handleBreak} disabled={breakAction.isPending}>
        {isOnBreak ? "End break" : "Start break"}
      </Button>
      <ActionError error={breakAction.error} />
    </section>
  );
}
