# Business rules

The rules the module must follow. Each rule has an ID. Test names start with it, for example `it("R-4.1.3 returns 409 on a second clock-in")`, and code review checks changes against it. The Status and Tests columns show what is implemented and where it is tested. In the Tests column, `api/`, `web/` and `shared/` stand for `apps/api/`, `apps/web/` and `packages/shared/`. "UI: ..." names the screen that shows the rule.

## 3 Roles

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-3.1 | An employee records their own time. | done | api/src/authorization/policies.test.ts; api/test/time-recording/clock.test.ts |
| R-3.2 | An employee sees only their own data. | done | api/src/authorization/policies.test.ts; api/test/timesheets/week-view.test.ts |
| R-3.3 | A manager can do everything an employee can do for their own data. | done | api/src/authorization/policies.test.ts; api/test/projects.test.ts |
| R-3.4 | A manager sees the timesheets of the employees in their team. | done | api/test/team.test.ts; api/test/timesheets/submitted-list.test.ts; api/test/timesheets/week-view.test.ts |
| R-3.5 | A manager approves the timesheets of the employees in their team. | done | api/test/timesheets/decide.test.ts |
| R-3.6 | An admin sees everything. | done | api/test/team.test.ts; api/test/timesheets/submitted-list.test.ts |
| R-3.7 | An admin reopens approved weeks. | done | api/test/timesheets/reopen.test.ts |
| R-3.8 | An admin books corrections. | done | api/test/overtime/overtime.test.ts |
| R-3.9 | An admin exports. | done | api/test/exports/approved-hours.test.ts |

## 4.1 Work day: clock in and clock out

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.1.1 | An employee clocks in at the start of the day, which opens a work day. | done | api/test/time-recording/clock.test.ts |
| R-4.1.2 | A user has at most one open work day. | done | api/test/db/0002-work-days-breaks-time-entries.test.ts; constraint `work_days_one_open_per_user` |
| R-4.1.3 | A clock-in while a work day is already open returns HTTP 409. | done | api/test/time-recording/clock.test.ts |
| R-4.1.4 | Two simultaneous clock-in requests result in exactly one open work day. | done | api/test/time-recording/clock.test.ts; api/test/db/0002-work-days-breaks-time-entries.test.ts |
| R-4.1.5 | The database guarantees the single open work day, not only the application code. | done | api/test/db/0002-work-days-breaks-time-entries.test.ts; constraint `work_days_one_open_per_user` |
| R-4.1.6 | An employee clocks out at the end of the day, which closes the work day. | done | api/test/time-recording/clock.test.ts |
| R-4.1.7 | Clocking out ends a running timer. | done | api/test/time-recording/clock.test.ts |
| R-4.1.8 | Clocking out ends a running break. | done | api/test/time-recording/clock.test.ts |

## 4.2 Project timer

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.2.1 | While clocked in, the employee starts a timer on a project. | done | api/test/time-recording/timer.test.ts |
| R-4.2.2 | The employee stops a running timer. | done | api/test/time-recording/timer.test.ts; api/test/time-recording/nothing-running.test.ts |
| R-4.2.3 | A timer can only be started on a project the employee is a member of. | done | api/test/time-recording/timer.test.ts; api/test/projects.test.ts |
| R-4.2.4 | Starting a timer without an open work day returns HTTP 409. | done | api/test/time-recording/timer.test.ts |
| R-4.2.5 | Only one timer runs per user. | done | api/test/time-recording/timer.test.ts; api/test/db/0002-work-days-breaks-time-entries.test.ts |
| R-4.2.6 | Starting a second timer stops the first one. | done | api/test/time-recording/timer.test.ts |
| R-4.2.7 | Stopping the first timer and starting the second happen in the same transaction. | done | api/test/time-recording/timer.test.ts (stop and start get the same minute); code: one `db.transaction` in `recordTime` |
| R-4.2.8 | A timer can be started on the general category "General". | done | api/test/manual-changes/time-entries.test.ts; api/test/db/0002-work-days-breaks-time-entries.test.ts |
| R-4.2.9 | A timer can be started on the general category "Meeting". | done | api/test/time-recording/timer.test.ts; api/test/db/0002-work-days-breaks-time-entries.test.ts |
| R-4.2.10 | Time on "General" and "Meeting" counts as working time. | done | shared/src/time/net-time.test.ts; api/test/timesheets/week-view.test.ts |

## 4.3 Breaks

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.3.1 | The employee starts a break. | done | api/test/time-recording/breaks.test.ts |
| R-4.3.2 | The employee ends a break. | done | api/test/time-recording/breaks.test.ts |
| R-4.3.3 | Starting a break stops the running timer. | done | api/test/time-recording/breaks.test.ts |
| R-4.3.4 | Ending a break does not restart the timer. | done | api/test/time-recording/breaks.test.ts |
| R-4.3.5 | Breaks are never deducted automatically. | done | api/test/time-recording/today.test.ts; shared/src/time/net-time.test.ts |
| R-4.3.6 | Only recorded breaks reduce the net working time. | done | api/test/time-recording/today.test.ts |
| R-4.3.7 | Net working time of a day = clock-out − clock-in − breaks. | done | api/test/time-recording/today.test.ts; shared/src/time/net-time.test.ts; api/test/timesheets/week-view.test.ts |

## 4.4 Manual entries and corrections

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.4.1 | An employee adds their own entries while the week is open. | done | api/test/manual-changes/work-days.test.ts; api/test/manual-changes/breaks.test.ts; api/test/manual-changes/time-entries.test.ts |
| R-4.4.2 | An employee edits their own entries while the week is open. | done | api/test/manual-changes/work-days.test.ts; api/test/manual-changes/breaks.test.ts; api/test/manual-changes/time-entries.test.ts |
| R-4.4.3 | An employee deletes their own entries while the week is open. | done | api/test/manual-changes/work-days.test.ts; api/test/manual-changes/breaks.test.ts; api/test/manual-changes/time-entries.test.ts |
| R-4.4.4 | An employee cannot add, edit or delete entries in a week that is not open. | done | api/test/manual-changes/time-entries.test.ts (rejected week); api/test/manual-changes/work-days.test.ts (submitted week); api/test/manual-changes/breaks.test.ts |
| R-4.4.5 | The end of an entry is after its start. | done | api/test/manual-changes/breaks.test.ts; api/test/db/0002-work-days-breaks-time-entries.test.ts; shared/src/time/work-day-times.test.ts |
| R-4.4.6 | An entry does not overlap the user's other entries. | done | api/test/manual-changes/time-entries.test.ts (parallel requests); api/test/db/0003-no-overlap-exclusions.test.ts |
| R-4.4.7 | An entry cannot be in the future. | done | api/test/manual-changes/time-entries.test.ts; shared/src/time/days.test.ts |
| R-4.4.8 | An entry that crosses midnight belongs to the day on which it starts. | done | shared/src/time/days.test.ts; shared/src/time/net-time.test.ts; api/test/exports/approved-hours.test.ts |
| R-4.4.9 | Every manual change requires a short reason. | done | api/test/manual-changes/time-entries.test.ts; api/test/db/0005-audit-log.test.ts; shared/src/value-lists.test.ts |
| R-4.4.10 | The reason for a manual change is stored. | done | api/test/timesheets/week-view.test.ts; api/test/audit-log/audit-log.test.ts |

## 4.5 Weekly timesheet

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.5.1 | There is one timesheet per employee and ISO week. | done | api/test/db/0004-timesheets-overtime-corrections.test.ts; constraint `timesheets_one_per_user_week` |
| R-4.5.2 | The timesheet shows totals per day. | done | api/test/timesheets/week-view.test.ts; shared/src/time/net-time.test.ts |
| R-4.5.3 | The timesheet shows totals per project. | done | api/test/timesheets/week-view.test.ts; shared/src/time/net-time.test.ts |
| R-4.5.4 | The timesheet shows target hours. | done | api/test/timesheets/week-view.test.ts (R-4.5.6 test); UI: My week |
| R-4.5.5 | The timesheet shows the difference between actual and target hours. | done | api/test/timesheets/week-view.test.ts |
| R-4.5.6 | Target hours come from the employee's work model. | done | api/test/timesheets/week-view.test.ts; shared/src/time/targets.test.ts |
| R-4.5.7 | A work model defines weekly hours and working weekdays (for example 40 h Monday to Friday, or 20 h Monday to Wednesday). | done | api/test/db/0001-users-projects-work-models.test.ts; shared/src/time/targets.test.ts |
| R-4.5.8 | A work model has a "valid from" date. | done | api/test/db/0001-users-projects-work-models.test.ts; shared/src/time/targets.test.ts; api/test/timesheets/week-view.test.ts |
| R-4.5.9 | A change of work model does not change past weeks. | done | api/test/timesheets/decide.test.ts |
| R-4.5.10 | A week starts in status open. | done | api/test/timesheets/week-view.test.ts; api/test/db/0004-timesheets-overtime-corrections.test.ts |
| R-4.5.11 | Status can change from open to submitted. | done | api/test/timesheets/submit.test.ts |
| R-4.5.12 | Status can change from submitted to approved. | done | api/test/timesheets/decide.test.ts; api/test/timesheets/owner-lock.test.ts |
| R-4.5.13 | Status can change from submitted to rejected. | done | api/test/timesheets/decide.test.ts |
| R-4.5.14 | Rejecting a week requires a comment. | done | api/test/timesheets/decide.test.ts; api/test/db/0004-timesheets-overtime-corrections.test.ts |
| R-4.5.15 | Status changes from rejected to open. | done | api/test/timesheets/reopen.test.ts |
| R-4.5.16 | A submitted week is locked for the employee. | done | api/test/timesheets/submit.test.ts; api/test/manual-changes/work-days.test.ts (R-4.4.4, submitted week) |
| R-4.5.17 | An approved week is locked for the employee. | done | No test of its own for the approved status. It uses the same check as a submitted week (`ensureWeekIsOpen`), covered by the R-4.4.4 tests |
| R-4.5.18 | Only an admin can reopen an approved week. | done | api/test/timesheets/reopen.test.ts; api/src/authorization/policies.test.ts |
| R-4.5.19 | Reopening an approved week requires a reason. | done | api/test/timesheets/reopen.test.ts; api/test/db/0005-audit-log.test.ts |

## 4.6 Overtime account

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.6.1 | Balance = sum of (actual − target) over all approved weeks + manual corrections. | done | api/test/overtime/overtime.test.ts; shared/src/time/overtime.test.ts |
| R-4.6.2 | Weeks that are not approved do not count toward the balance. | done | api/test/overtime/overtime.test.ts |
| R-4.6.3 | An admin books overtime corrections. | done | api/test/overtime/overtime.test.ts; api/src/authorization/policies.test.ts |
| R-4.6.4 | A correction can be plus or minus. | done | api/test/overtime/overtime.test.ts; api/test/db/0004-timesheets-overtime-corrections.test.ts |
| R-4.6.5 | A correction requires a reason. | done | api/test/overtime/overtime.test.ts; api/test/db/0004-timesheets-overtime-corrections.test.ts |
| R-4.6.6 | The employee sees their balance. | done | api/test/overtime/overtime.test.ts; UI: My week |
| R-4.6.7 | The employee sees the history that leads to the balance. | done | api/test/overtime/overtime.test.ts; UI: My week |
| R-4.6.8 | The balance carries over into the next year. | done | api/test/overtime/overtime.test.ts; shared/src/time/overtime.test.ts |
| R-4.6.9 | An ISO week that spans two years counts once. | done | api/test/overtime/overtime.test.ts; shared/src/time/weeks.test.ts |

## 4.7 Authorization

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.7.1 | Every endpoint checks permissions in the API. Hiding buttons in the interface is not enough. | done | api/test/session.test.ts; 401 and role cases in the test file of each endpoint |
| R-4.7.2 | An employee can access only their own data. | done | api/test/timesheets/week-view.test.ts; api/test/time-recording/today.test.ts; api/src/authorization/policies.test.ts |
| R-4.7.3 | A manager can access their own data and the data of their team members. | done | api/test/timesheets/decide.test.ts; api/test/overtime/overtime.test.ts; api/test/audit-log/audit-log.test.ts |
| R-4.7.4 | An admin can access everything. | done | api/test/timesheets/week-view.test.ts; api/test/overtime/overtime.test.ts; api/test/audit-log/audit-log.test.ts |
| R-4.7.5 | A manager cannot approve their own timesheet. | done | api/test/timesheets/decide.test.ts; api/test/db/0004-timesheets-overtime-corrections.test.ts; constraint `timesheets_not_own_decision` |
| R-4.7.6 | A request for someone else's data returns either 403 or 404, one chosen code. | done | api/test/timesheets/week-view.test.ts; api/test/timesheets/reopen.test.ts; api/test/overtime/overtime.test.ts; api/test/audit-log/audit-log.test.ts |
| R-4.7.7 | The chosen code is used consistently across all endpoints. | done | The same 404 and 403 cases are tested on the week, timesheet action, overtime, audit log and work day endpoints (see R-4.7.6) |
| R-4.7.8 | The README explains the choice of 403 or 404. | done | README, section Decisions and why |

## 4.8 Audit log

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.8.1 | Every change to an entry is logged. | done | api/test/manual-changes/*.test.ts; api/test/time-recording/*.test.ts |
| R-4.8.2 | An entry change record holds the old and the new value. | done | api/test/audit-log/audit-log.test.ts; api/test/manual-changes/time-entries.test.ts; web/src/components/field-changes/changed-fields.test.ts |
| R-4.8.3 | Every submit is logged. | done | api/test/timesheets/submit.test.ts |
| R-4.8.4 | Every approve is logged. | done | api/test/timesheets/decide.test.ts |
| R-4.8.5 | Every reject is logged. | done | api/test/timesheets/decide.test.ts |
| R-4.8.6 | Every reopen is logged. | done | api/test/timesheets/reopen.test.ts |
| R-4.8.7 | Every overtime correction is logged. | done | api/test/overtime/overtime.test.ts; api/test/db/0005-audit-log.test.ts |
| R-4.8.8 | Each audit record holds who made the change. | done | api/test/audit-log/audit-log.test.ts; api/test/db/0005-audit-log.test.ts |
| R-4.8.9 | Each audit record holds when the change was made. | done | api/test/audit-log/audit-log.test.ts; api/test/db/0005-audit-log.test.ts |
| R-4.8.10 | Each audit record holds what changed. | done | api/test/audit-log/audit-log.test.ts; api/test/db/0005-audit-log.test.ts |
| R-4.8.11 | Each audit record holds the reason. | done | api/test/audit-log/audit-log.test.ts; api/test/db/0005-audit-log.test.ts; constraint `audit_log_reason_required` |
| R-4.8.12 | Audit records cannot be changed through the API. | done | api/test/audit-log/audit-log.test.ts (no route); api/test/db/0006-audit-log-append-only.test.ts |
| R-4.8.13 | Audit records cannot be deleted through the API. | done | api/test/audit-log/audit-log.test.ts (no route); api/test/db/0006-audit-log-append-only.test.ts |
| R-4.8.14 | The admin sees the whole audit log. | done | api/test/audit-log/audit-log.test.ts; UI: Admin |
| R-4.8.15 | An employee sees the history of their own entries. | partial: the API returns the history of the user's work days, breaks and entries (`GET /users/:userId/history`). The screens show only this week's manual changes | api/test/audit-log/audit-log.test.ts; UI: My week |

## 4.9 Export

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.9.1 | The admin exports the approved hours of a month as CSV. | done | api/test/exports/approved-hours.test.ts; api/src/modules/exports/csv.test.ts |
| R-4.9.2 | The CSV has the columns employee, date, project or category, start, end, break, net duration. | done | api/test/exports/approved-hours.test.ts |
| R-4.9.3 | Only approved weeks are exported. | done | api/test/exports/approved-hours.test.ts |

## 4.10 Time and time zones

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-4.10.1 | All timestamps are stored in UTC. | done | No test of its own. Every instant column is `timestamptz`, and the API tests compare UTC instants |
| R-4.10.2 | The company time zone is Europe/Berlin. | done | shared/src/time/days.test.ts; shared/src/time/format.test.ts; shared/src/time/months.test.ts |
| R-4.10.3 | Day boundaries follow the company time zone, not the time zone of the server or the browser. | done | shared/src/time/days.test.ts; shared/src/time/months.test.ts; api/test/manual-changes/work-days.test.ts |
| R-4.10.4 | Week boundaries follow the company time zone, not the time zone of the server or the browser. | done | shared/src/time/weeks.test.ts; api/test/timesheets/week-view.test.ts; api/test/time-recording/clock.test.ts |
| R-4.10.5 | Weeks with a daylight-saving change are calculated correctly. | done | shared/src/time/weeks.test.ts; shared/src/time/instants.test.ts; shared/src/time/targets.test.ts; api/test/exports/approved-hours.test.ts |
| R-4.10.6 | A day with a daylight-saving change has 23 or 25 hours. | done | shared/src/time/days.test.ts; shared/src/time/work-day-times.test.ts; api/test/timesheets/week-view.test.ts |
| R-4.10.7 | Durations are shown as hours:minutes (for example 8:57 h). | done | shared/src/time/format.test.ts |
| R-4.10.8 | Durations are never shown as decimals (for example 8.95 h). | done | shared/src/time/format.test.ts |

## 5 User interface

| ID | Requirement | Status | Tests |
|---|---|---|---|
| R-5.1 | The interface has four screens: My day, My week, Team, Admin. | done | UI: `navigation-items.ts`. An employee sees My day and My week, a manager adds Team, an admin sees Team and Admin because an admin records no time (O-14) |
| R-5.2 | Every screen is usable on a phone 360 px wide. | done | No automated test. Checked by hand at 360 px |
| R-5.3 | Every screen is usable on a desktop. | done | No automated test. Checked by hand at 1280 px |
| R-5.4 | My day: the user can clock in and clock out. | done | UI: My day; api/test/time-recording/clock.test.ts |
| R-5.5 | My day: the user can run a timer with a project choice. | done | UI: My day; api/test/time-recording/timer.test.ts |
| R-5.6 | My day: the user can start and end a break. | done | UI: My day; api/test/time-recording/breaks.test.ts |
| R-5.7 | My day: shows today's entries. | done | UI: My day; api/test/time-recording/today.test.ts |
| R-5.8 | My day: shows the running time live. | done | web/src/screens/my-day/live-net-time.test.ts |
| R-5.9 | My week: shows a table of the week. | done | UI: My week; api/test/timesheets/week-view.test.ts |
| R-5.10 | My week: shows totals. | done | UI: My week; api/test/timesheets/week-view.test.ts |
| R-5.11 | My week: shows target. | done | UI: My week; api/test/timesheets/week-view.test.ts |
| R-5.12 | My week: shows difference. | done | UI: My week; api/test/timesheets/week-view.test.ts |
| R-5.13 | My week: the user can submit the week. | done | UI: My week; api/test/timesheets/submit.test.ts |
| R-5.14 | Team (manager): lists submitted weeks. | done | UI: Team; api/test/timesheets/submitted-list.test.ts |
| R-5.15 | Team (manager): has a detail view of a week. | done | web/src/navigation/route.test.ts; api/test/timesheets/week-view.test.ts |
| R-5.16 | Team (manager): the manager can approve a week. | done | UI: Team; api/test/timesheets/decide.test.ts |
| R-5.17 | Team (manager): the manager can reject a week. | done | UI: Team; api/test/timesheets/decide.test.ts |
| R-5.18 | Admin: the admin can book overtime corrections. | done | UI: Admin; api/test/overtime/overtime.test.ts |
| R-5.19 | Admin: the admin can reopen a week. | done | UI: Admin; api/test/timesheets/reopen.test.ts |
| R-5.20 | Admin: the admin can run a CSV export. | done | UI: Admin; api/test/exports/approved-hours.test.ts |
| R-5.21 | Admin: the admin can view the audit log. | done | web/src/navigation/route.test.ts; api/test/audit-log/audit-log.test.ts |
| R-5.22 | The state is correct after a page reload. | done | No automated test. The screens load their state from the API (see R-5.23) |
| R-5.23 | A running timer keeps running after reload, because the server knows the start time, not the browser. | done | api/test/time-recording/today.test.ts |
| R-5.24 | Every screen has a loading state. | done | UI: `Skeleton` on the screens; web/src/hooks/use-remote-data.test.ts |
| R-5.25 | Every screen has an empty state. | done | UI: an empty text on each list. No automated test |
| R-5.26 | Every screen has an error state. | done | UI: `ErrorPanel` and `ActionError`. No automated test |
| R-5.27 | The interface is in English. | done | UI: all text is English. No automated test |

## Open points

The specification leaves these questions open. Each has a working decision so the work can go on. Final decisions move to the README.

| # | Question | Working decision | State |
|---|---|---|---|
| O-1 | Who belongs to a manager's team? | Every employee has one manager (`manager_id`). Project membership is separate. | decided |
| O-2 | Who approves a manager's own timesheet? | An admin. | decided |
| O-3 | Is actual time for the timesheet and overtime the net work day or the sum of entries? | The net work day (R-4.3.7). Time inside a work day that no entry covers is shown as "Unassigned" in the per-project totals and in the CSV, so the project totals add up to the day and payroll gets every hour. | decided |
| O-4 | Who may correct clock-in, clock-out and breaks? | The employee, in an open week, with a reason and an audit record, the same way as entries (R-4.4). Nobody else changes time data. The manager sees manual changes marked with their reason and rejects the week if something is wrong. An admin can reopen an approved week so the employee can correct it. | decided |
| O-5 | 403 or 404 for someone else's data? | 404 for someone else's data and for records that do not exist, so the API does not reveal what exists. 403 only for actions the role can never do: a manager approving or rejecting their own week, a non-admin calling an admin action. The role is checked before any record is loaded, so a 403 never reveals that a record exists. | decided |
| O-6 | How are durations rounded to minutes? | Instants are recorded to the whole minute, so every duration is an exact number of minutes. A timer, break or work day that stops in the minute it started is deleted instead of saved, because it would have zero length. The deleted row is logged as `discarded` and needs no reason. | decided |
| O-7 | How does a month export handle a week that spans two months? | Only the days of the chosen month are exported, and only if their ISO week is approved. | decided |
| O-8 | Can a work day cross midnight? | Yes. It belongs to the day it starts on, like entries (R-4.4.8). | decided |
| O-9 | Which status does a reopened week return to? | Open. | decided |
| O-10 | Do admin corrections cover other users' time data? | No. Admin corrections are overtime corrections only (R-4.6.3). To fix an approved week, the admin reopens it and the employee corrects it. | decided |
| O-11 | How is the weekly target split into days? | Weekly minutes divided by the number of working weekdays. When that does not divide evenly, the first working days get one extra minute each, so the days add up to the weekly target. Each day uses the work model valid on that day. Days before the first work model have a target of 0. | decided |
| O-12 | Can a week be submitted before it ends, or with an open work day? | It can be submitted before Sunday, but not while it has an open work day. | decided |
| O-13 | How does a rejected week become open again? | The employee moves it from rejected to open with one logged action. While the week is rejected it shows the manager's comment. A rejected week is not open, and only open weeks can be changed (R-4.4.1 to R-4.4.4), so this is the rejected → open step of R-4.5.15. | decided |
| O-14 | Does the admin record their own time? | No. The admin is an office role without a work model, so nobody has to approve an admin's week. Time recording and submit return 403 for an admin. | decided |
| O-15 | How are approved weeks protected from a later change of the work model? | Approving a week saves its target and actual minutes on the timesheet. The overtime balance is the sum of these saved values plus corrections, so a later change of a work model never changes an approved week (R-4.5.9). Work models have no API in this module, they come from the seed. | decided |
| O-16 | What is one row of the CSV export? | One row per entry, plus one "Unassigned" row for each stretch of a work day that no entry covers. Start and end in Berlin time, break = the breaks inside the row's span, durations as `H:MM`. | decided |
| O-17 | What happens when a timer starts during a break? | The break ends in the same transaction, then the timer starts. | decided |
| O-18 | Can one day have several work days (clock out at noon, clock in again later)? | Yes. Work days of a user never overlap, and the net time of a day is the sum over the work days that start on it. Only one work day is open at a time (R-4.1.2). | decided |
| O-19 | Can an entry overlap a break? | Yes. The break is subtracted from the entry's net time. Entries must lie inside a work day. | decided |
| O-20 | Can the employee clock in, run a timer or take a break in a week that is not open? | No. It returns 409 `WEEK_LOCKED`. | decided |
| O-21 | Which status codes do invalid entries get? | 400 when the request itself is wrong (end before start, entry in the future). 409 when it conflicts with stored data (overlap, locked week). 404 for a project the employee is not a member of. | decided |
| O-22 | Who else approves weeks and reads the audit log? | An admin can approve or reject any submitted week. A manager reads the history of their team's entries. | decided |
| O-23 | Do public holidays reduce the target hours? | No. Left out on purpose, listed in the README. | decided |
| O-24 | Which day does an entry inside a night shift belong to? | A work day and everything in it belong to the Berlin date of its clock-in. An entry that crosses midnight belongs to the day it starts on (R-4.4.8). An entry that starts after midnight inside a night shift belongs to its work day's date, so day totals, project totals and Unassigned always add up and one week lock covers the whole shift. | decided |
| O-25 | Can an edit move a record into another week? | No. Edits that would move a record into another week are rejected with 409 `WEEK_CHANGE_NOT_ALLOWED`. The employee deletes the record and adds a new one. | decided |
| O-26 | Which records can be edited by hand, and what holds them together? | Only closed work days, breaks and entries are edited manually. A running one is stopped first. A work day with breaks or entries cannot be deleted (409 `WORK_DAY_NOT_EMPTY`). Changing a work day keeps its breaks and entries inside it (409 `OUTSIDE_WORK_DAY`). | decided |
| O-27 | Can a week that has not started be submitted? | No. It returns 400 `WEEK_IN_FUTURE`. | decided |
| O-28 | Does a rejected week keep the manager's comment after the owner reopens it? | Yes, until the next submit, so the employee sees what to fix. | decided |
| O-29 | When is project membership checked for a manual entry? | Only when the entry gets a project it did not have before: a new entry, or an edit that changes the project (404 for a project the user is not a member of). An edit that keeps the project only changes the times, so an employee who left a project can still correct old entries on it. | decided |
