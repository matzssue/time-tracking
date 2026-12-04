---
name: time-and-timezones
description: Rules and reference cases for dates, days, ISO weeks, durations, daylight saving and the company time zone (Europe/Berlin). Use whenever code or tests compute day or week boundaries, net working time, target hours, overtime, exports, or format a time or duration.
---

# Time and time zones

Most bugs in time tracking come from time zones. These rules keep them out.

## Three kinds of time

| Kind | Meaning | Type in code | Stored as |
| --- | --- | --- | --- |
| Instant | a moment, for example "clocked in" | `Temporal.Instant` | `timestamp with time zone`, UTC |
| Local date | a calendar day in Berlin | `Temporal.PlainDate` | `date` |
| ISO week | Monday to Sunday, numbered by ISO 8601 | `{ isoYear, isoWeek }` | two `smallint` columns |

Converting between them happens only in `packages/shared/src/time`. Nothing else imports the date library or does date math.

## Rules

1. Store every instant in UTC.
2. The company time zone is the constant `COMPANY_TIME_ZONE = "Europe/Berlin"`. The server's and the browser's time zones never matter.
3. A day starts at 00:00 Berlin time. Its UTC start and end come from converting the local date in `Europe/Berlin`. Never add 24 hours to get the next day.
4. A work day and everything in it belong to the Berlin date of its clock-in. An entry that crosses midnight belongs to the day it starts on. An entry that starts after midnight inside a night shift belongs to its work day's date (O-24). Breaks and entries are loaded by `work_day_id`, never by their own times. Work days are selected by a `clocked_in_at` range from `packages/shared/src/time`.
5. A week is identified by `isoYear` and `isoWeek`, never by calendar year. 29 December can be in week 1 of the next year.
6. Durations come from subtracting UTC instants. That is why a day with the clock change is right without special code.
7. Instants are recorded to the whole minute (seconds dropped). Every duration is then a whole number of minutes, and the shown start and end times add up to the shown duration. A timer, break or work day that stops in the same minute it started would have zero length, so it is deleted instead of saved, in the same transaction.
8. Durations are shown as hours and minutes, never as decimals. `formatDuration` from `packages/shared` returns `H:MM` (`8:57`, `-1:15`), which is also the CSV format. The UI adds " h" where it shows a unit (`8:57 h`).
9. Code that needs "now" gets it as a parameter or from the injected clock. Pure functions never read the clock.

## Net time and totals

- Net time of a day = for every work day that starts on that local date: clock-out − clock-in − the breaks inside it. A day can have several work days, one after another.
- Net time of an entry = its duration minus the breaks inside it. Entries lie inside a work day.
- Per-project totals group the entries' net time by project or category. The part of the day's net time that no entry covers is "Unassigned". Project totals plus Unassigned always equal the day's net time.
- The CSV has one row per entry and one "Unassigned" row per uncovered stretch. Start and end in Berlin time, durations as `H:MM`.

## Target hours

- The work model has `weeklyMinutes`, `workingWeekdays` (ISO weekday numbers, 1 = Monday) and `validFrom` (a local date).
- Target for one day = `weeklyMinutes / workingWeekdays.length` if the weekday is a working day, otherwise 0.
- For each day, use the model whose `validFrom` is the latest one on or before that day. If the model changes in the middle of a week, the days before and after the change use different models.
- When the weekly minutes do not divide evenly, the first working days of the week get one extra minute each, so the days always add up to the weekly target (2400 minutes over 7 days: six days of 343, one of 342).
- Days before the first work model of a user have a target of 0.
- A week's target is the sum of its daily targets. Daylight saving does not change the target.

## Overtime

- Approving a week saves `target_minutes` and `actual_minutes` on the timesheet. Reopening clears them, approving again saves them again.
- Balance = sum of `actual_minutes - target_minutes` over approved weeks + sum of manual corrections. It reads the saved values and never recalculates approved weeks, so a later change of a work model cannot change them.
- A week that spans two years is one row (`isoYear`, `isoWeek`), so it counts once.
- The balance never resets at the end of a year.

## Library

Use the Temporal API through `temporal-polyfill`. It has separate types for instants and local dates, and `hoursInDay` shows the 23 and 25 hour days directly.

- Database boundary: Drizzle returns `Date` objects. Convert with `Temporal.Instant.fromEpochMilliseconds(date.getTime())`.
- HTTP boundary: instants travel as ISO strings, local dates as `YYYY-MM-DD`. Convert with `Temporal.Instant.from` and `Temporal.PlainDate.from`.
- Turning a Berlin wall-clock time into an instant always passes `disambiguation: "reject"`, so a time that does not exist (02:30 on 29 March) or exists twice (02:30 on 25 October) is an error, not a silent guess.

## Reference cases for tests

| Case | Facts |
| --- | --- |
| spring forward | 2026-03-29 in Berlin runs from 2026-03-28T23:00Z to 2026-03-29T22:00Z: 23 hours. 02:00 local does not exist. |
| fall back | 2026-10-25 runs from 2026-10-24T22:00Z to 2026-10-25T23:00Z: 25 hours. 02:00 to 03:00 local happens twice. |
| night shift over the clock change | clock in 2026-10-24 22:00 local, clock out 2026-10-25 06:00 local = 9:00 h, belongs to 2026-10-24 |
| entry across midnight | 22:00 to 02:00 local belongs to the start day and lasts 4:00 h |
| entry after midnight inside a night shift | work day Sunday 2026-11-01 22:00 to Monday 2026-11-02 06:00 Berlin, entry 01:00 to 05:00 on Monday: everything counts on 2026-11-01, in ISO week 2026-W44. Monday 2026-11-02 itself is 2026-W45. |
| ISO week across the year | 2025-12-29 (Monday) is 2026-W01. 2026-W53 runs from 2026-12-28 to 2027-01-03. 2027-01-04 is 2027-W01. |
| work model change mid-week | 40 h Mon-Fri until Wednesday, 20 h Mon-Wed from Thursday: Mon-Wed 8:00 each, Thu-Fri 0:00, week target 24:00 h |
| uneven daily target | 20 h over 3 days = 400 minutes = 6:40 h per day |
| entry with a break inside | entry 08:00 to 16:00 with a break 12:00 to 12:30 = 7:30 h net |
| unassigned time | clocked in 07:00 to 15:30, break 0:30, entries 7:00 h = 1:00 h Unassigned |
