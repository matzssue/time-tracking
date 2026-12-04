import { Temporal } from "temporal-polyfill";
import { COMPANY_TIME_ZONE } from "./company-time-zone";
import { dayAfter, instantAtLocalTime } from "./days";

export type WorkDayStart = { date: Temporal.PlainDate; time: string };

type ClockChange = "skipped" | "repeated";

export type WorkDayTime =
  | { status: "valid"; instant: Temporal.Instant; date: Temporal.PlainDate; isNextDay: boolean }
  | { status: "skipped"; date: Temporal.PlainDate; isNextDay: boolean }
  | { status: "repeated"; date: Temporal.PlainDate; isNextDay: boolean };

export function workDayStartOf(clockedInAt: Temporal.Instant): WorkDayStart {
  const local = clockedInAt.toZonedDateTimeISO(COMPANY_TIME_ZONE);
  return {
    date: local.toPlainDate(),
    time: local.toPlainTime().toString({ smallestUnit: "minute" }),
  };
}

function clockChangeAt(date: Temporal.PlainDate, localTime: string): ClockChange | null {
  const dateTime = date.toPlainDateTime(Temporal.PlainTime.from(localTime));
  const earlier = dateTime.toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "earlier" });
  const later = dateTime.toZonedDateTime(COMPANY_TIME_ZONE, { disambiguation: "later" });
  if (earlier.equals(later)) {
    return null;
  }
  return earlier.hoursInDay < 24 ? "skipped" : "repeated";
}

// O-24: a work day and everything in it belong to the clock-in date,
// so a time earlier than the clock-in time is on the next day.
export function instantInWorkDay(workDayStart: WorkDayStart, localTime: string): WorkDayTime {
  const isNextDay = Temporal.PlainTime.compare(localTime, workDayStart.time) < 0;
  const date = isNextDay ? dayAfter(workDayStart.date) : workDayStart.date;
  const clockChange = clockChangeAt(date, localTime);
  if (clockChange !== null) {
    return { status: clockChange, date, isNextDay };
  }
  return { status: "valid", instant: instantAtLocalTime(date, localTime), date, isNextDay };
}
