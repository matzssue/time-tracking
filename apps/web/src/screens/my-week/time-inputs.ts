import {
  Temporal,
  formatDayLabel,
  instantInWorkDay,
  localDateOf,
  type WorkDayStart,
} from "@time-tracking/shared";
import { FormInputError } from "../../copy/error-message";
import { timeOfDayText } from "../../copy/time-text";

export type SavedTime = { instant: string; localTime: string };

export type TimeInput = { label: string; localTime: string; saved: SavedTime | null };

export type IsoTimeRange = { start: string; end: string };

export function savedTimeOf(isoInstant: string | null): SavedTime | null {
  return isoInstant === null ? null : { instant: isoInstant, localTime: timeOfDayText(isoInstant) };
}

type SavedWorkDayTimes = { clockIn: SavedTime | null; clockOut: SavedTime | null };

type WorkDayTimeInputs = { clockIn: TimeInput; clockOut: TimeInput };

// A new date moves both times. A new clock-in moves the clock-out too: a night shift 22:00 to
// 06:00 whose clock-in becomes 05:00 must end at 06:00 the same day, not 25 hours later.
export function workDayTimeInputs(
  saved: SavedWorkDayTimes,
  isDateUnchanged: boolean,
  clockInTime: string,
  clockOutTime: string,
): WorkDayTimeInputs {
  const savedClockIn = isDateUnchanged ? saved.clockIn : null;
  const isClockInUnchanged = savedClockIn !== null && clockInTime === savedClockIn.localTime;
  return {
    clockIn: { label: "Clock-in", localTime: clockInTime, saved: savedClockIn },
    clockOut: {
      label: "Clock-out",
      localTime: clockOutTime,
      saved: isClockInUnchanged ? saved.clockOut : null,
    },
  };
}

// An untouched field keeps its saved instant. Working it out again from "HH:MM" could move it
// to another day, or fail for a time that happens twice on the night the clocks go back.
function savedInstantOf({ localTime, saved }: TimeInput): string | null {
  return saved !== null && localTime === saved.localTime ? saved.instant : null;
}

function isoInstantOf(workDayStart: WorkDayStart, input: TimeInput): string {
  const savedInstant = savedInstantOf(input);
  if (savedInstant !== null) {
    return savedInstant;
  }
  const { label, localTime } = input;
  const time = instantInWorkDay(workDayStart, localTime);
  const dayLabel = formatDayLabel(time.date);
  if (time.status === "skipped") {
    throw new FormInputError(
      `${label} ${localTime} does not exist on ${dayLabel}, because the clocks go forward an hour that night. Choose another time.`,
    );
  }
  if (time.status === "repeated") {
    throw new FormInputError(
      `${label} ${localTime} happens twice on ${dayLabel}, because the clocks go back an hour that night. Choose a time outside the repeated hour.`,
    );
  }
  return time.instant.toString();
}

export function isoTimeRangeOf(
  workDayStart: WorkDayStart,
  start: TimeInput,
  end: TimeInput,
): IsoTimeRange {
  return { start: isoInstantOf(workDayStart, start), end: isoInstantOf(workDayStart, end) };
}

export function workDayStartNote(workDayStart: WorkDayStart): string {
  return `The work day starts at ${workDayStart.time} on ${formatDayLabel(workDayStart.date)}. An earlier time is on the next day.`;
}

function dateOfInput(workDayStart: WorkDayStart, input: TimeInput): Temporal.PlainDate {
  const savedInstant = savedInstantOf(input);
  if (savedInstant !== null) {
    return localDateOf(Temporal.Instant.from(savedInstant));
  }
  return instantInWorkDay(workDayStart, input.localTime).date;
}

// O-24: a time on the day after the clock-in is marked "(+1)", like on My day.
export function nextDayHint(
  workDayStart: WorkDayStart | null,
  input: TimeInput,
): string | undefined {
  if (workDayStart === null || workDayStart.time === "" || input.localTime === "") {
    return undefined;
  }
  const date = dateOfInput(workDayStart, input);
  return date.equals(workDayStart.date) ? undefined : `(+1) ${formatDayLabel(date)}`;
}
