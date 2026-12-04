import {
  ENTRY_CATEGORIES,
  type Project,
  type ProjectsResponse,
  type StartTimerRequest,
  type Temporal,
  type TimeEntry,
  type Today,
} from "@time-tracking/shared";
import { useId, useState, type ReactElement } from "react";
import { startTimer, stopTimer } from "../../api/time-recording";
import { ActionError } from "../../components/action-error/action-error";
import { Button } from "../../components/button/button";
import { categoryLabels, entryLabel } from "../../copy/entry-label";
import { durationText, sinceText } from "../../copy/time-text";
import { useAction } from "../../hooks/use-action";
import type { RemoteDataControls } from "../../hooks/use-remote-data";
import type { ApplyToday } from "./apply-today";
import { runningMinutesSince } from "./live-net-time";
import "./timer-panel.scss";

type TimerPanelProps = {
  today: Today;
  now: Temporal.Instant;
  projects: RemoteDataControls<ProjectsResponse>;
  applyToday: ApplyToday;
};

const noChoice = "";

function startTimerRequestFor(choice: string): StartTimerRequest {
  const category = ENTRY_CATEGORIES.find((candidate) => candidate === choice);
  return category === undefined ? { projectId: choice } : { category };
}

function isRunningChoice(runningEntry: TimeEntry | null, choice: string): boolean {
  if (runningEntry === null) {
    return false;
  }
  return choice === runningEntry.projectId || choice === runningEntry.category;
}

function timerStatusText(
  runningEntry: TimeEntry | null,
  projects: readonly Project[] | null,
  now: Temporal.Instant,
): string {
  if (runningEntry === null) {
    return "No timer running. Pick a project and start one.";
  }
  return `${entryLabel(runningEntry, projects)}, since ${sinceText(runningEntry.startedAt, now)}`;
}

export function TimerPanel({ today, now, projects, applyToday }: TimerPanelProps): ReactElement {
  const [choice, setChoice] = useState(noChoice);
  const timerAction = useAction();
  const selectId = useId();
  const headingId = useId();
  const { runningEntry } = today;
  const loadedProjects = projects.state.status === "success" ? projects.state.data : null;

  function handleStart(): void {
    timerAction.run(() => applyToday(() => startTimer(startTimerRequestFor(choice))));
  }

  function handleStop(): void {
    timerAction.run(() => applyToday(stopTimer));
  }

  return (
    <section className="timer-panel" aria-labelledby={headingId}>
      <h2 className="timer-panel__title" id={headingId}>
        Timer
      </h2>
      <div
        className={
          runningEntry === null
            ? "timer-panel__status"
            : "timer-panel__status timer-panel__status--running"
        }
      >
        <p className="timer-panel__status-text" aria-live="polite">
          {timerStatusText(runningEntry, loadedProjects, now)}
        </p>
        {runningEntry !== null && (
          <p className="timer-panel__running-time">
            {durationText(runningMinutesSince(runningEntry.startedAt, now))}
          </p>
        )}
      </div>
      {runningEntry !== null && (
        <Button isFullWidth onClick={handleStop} disabled={timerAction.isPending}>
          Stop timer
        </Button>
      )}
      <div className="timer-panel__start">
        <label className="timer-panel__label" htmlFor={selectId}>
          {runningEntry === null ? "Project or category" : "Switch to"}
        </label>
        <select
          id={selectId}
          className="timer-panel__select"
          value={choice}
          onChange={(event) => {
            setChoice(event.target.value);
          }}
        >
          <option value={noChoice} disabled>
            Choose a project
          </option>
          {(loadedProjects ?? []).map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
          {ENTRY_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {categoryLabels[category]}
            </option>
          ))}
        </select>
        {projects.state.status === "error" && (
          <div className="timer-panel__projects-error">
            <p className="timer-panel__projects-error-text">
              Your projects could not be loaded. General and Meeting still work.
            </p>
            <Button onClick={projects.retry}>Try again</Button>
          </div>
        )}
        <Button
          isFullWidth
          onClick={handleStart}
          disabled={
            choice === noChoice || isRunningChoice(runningEntry, choice) || timerAction.isPending
          }
        >
          {runningEntry === null ? "Start timer" : "Switch timer"}
        </Button>
      </div>
      <ActionError error={timerAction.error} />
    </section>
  );
}
