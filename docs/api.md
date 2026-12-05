# API

All routes are under `/api`. Bodies and responses are JSON, validated by the Zod schemas in `packages/shared`. Instants are ISO strings in UTC, local dates are `YYYY-MM-DD`, durations are whole minutes. "Who am I" comes from the session cookie only.

Errors have one shape: `{ "error": { "code": "WEEK_LOCKED", "message": "..." } }`. Status codes follow `.claude/rules/api.md`: 400 invalid request, 401 no session, 403 an action the role can never do, 404 not found or not yours to see, 409 conflict with stored data.

Every change listed under "Time recording", "Manual changes", "Weeks" and "Overtime" runs in one transaction with the owner lock and writes its audit record in the same transaction.

## Session

| Method and path | Who | Body | Result |
| --- | --- | --- | --- |
| `GET /auth/users` | anyone | | `200` users for the dev login list: `id`, `name`, `role` |
| `POST /auth/login` | anyone | `{ userId }` | `204`, sets the signed session cookie. Unknown user: 404 |
| `POST /auth/logout` | signed in | | `204`, clears the cookie |
| `GET /me` | signed in | | `200` `{ id, name, role, managerId }` |

## Reference data

| Method and path | Who | Result |
| --- | --- | --- |
| `GET /projects` | employee, manager | `200` the projects the user is a member of |
| `GET /team` | manager, admin | `200` the users the actor may see: a manager's team, or every employee and manager for an admin |

## Time recording (own time, employee and manager)

An admin gets 403 on every route in this section.

| Method and path | Body | Result | Errors |
| --- | --- | --- | --- |
| `GET /today` | | `200` `Today` | |
| `POST /work-days/clock-in` | | `200` `Today` | `ALREADY_CLOCKED_IN` 409, `WEEK_LOCKED` 409 |
| `POST /work-days/clock-out` | | `200` `Today`; the running entry and break end at the same instant | `NOT_CLOCKED_IN` 409 |
| `POST /timer/start` | `{ projectId }` or `{ category }` | `200` `Today`; a running break ends, a running entry stops first | `NOT_CLOCKED_IN` 409, `WEEK_LOCKED` 409, project not a member: 404 |
| `POST /timer/stop` | | `200` `Today` | `NO_RUNNING_TIMER` 409 |
| `POST /breaks/start` | | `200` `Today`; a running entry stops | `NOT_CLOCKED_IN` 409, `BREAK_ALREADY_RUNNING` 409, `WEEK_LOCKED` 409 |
| `POST /breaks/end` | | `200` `Today` | `NO_RUNNING_BREAK` 409 |

Every action returns the new state of the day, so the screen redraws from one answer. Every instant comes from the injected clock, cut to the minute. A row that would end in the minute it started is deleted and logged as `discarded`, so it simply disappears from `Today`. The week that is checked for `WEEK_LOCKED` is the week of the open work day (O-24), or for a clock-in the week of the clock-in date.

Clock-out, timer stop and break end never check the week: an open work day keeps its week open, because a week with an open work day cannot be submitted (O-12).

## Shapes

```ts
type WorkDay = { id: string; clockedInAt: string; clockedOutAt: string | null };
type Break = { id: string; workDayId: string; startedAt: string; endedAt: string | null };
type TimeEntry = {
  id: string;
  workDayId: string;
  projectId: string | null;
  category: "general" | "meeting" | null;
  startedAt: string;
  endedAt: string | null;
};
type Today = {
  workDay: WorkDay | null;        // the open work day, or null when clocked out
  runningEntry: TimeEntry | null;
  runningBreak: Break | null;
  netMinutes: number;             // net time of the open work day so far, 0 when clocked out
};

type UnassignedStretch = {
  startedAt: string;
  endedAt: string | null;          // null while it runs up to now in an open work day
  minutes: number;                 // net, without the breaks inside it (O-3)
};
type WeekDay = {
  date: string;                    // YYYY-MM-DD, Monday to Sunday
  workDays: {
    workDay: WorkDay;
    breaks: Break[];
    entries: TimeEntry[];
    unassignedStretches: UnassignedStretch[]; // stretches no entry covers, in time order
  }[];
  netMinutes: number;              // work days that start on this date (O-24)
  targetMinutes: number;           // from the current work model, also in an approved week
};
type TimesheetWeek = {
  userId: string;
  isoYear: number;
  isoWeek: number;
  status: "open" | "submitted" | "approved" | "rejected";
  submittedAt: string | null;
  decidedAt: string | null;
  rejectionComment: string | null;
  days: WeekDay[];                 // always seven
  totalsByProject: { projectId: string | null; category: "general" | "meeting" | null; minutes: number }[];
  projects: { id: string; name: string }[]; // every project the totals and the manual changes refer to
  unassignedMinutes: number;
  targetMinutes: number;           // the saved value once approved
  actualMinutes: number;           // net time of the week; the saved value once approved
  differenceMinutes: number;       // actual − target
  manualChanges: AuditRecord[];    // created, updated and deleted records of this week, oldest first
};
type AuditRecord = {
  id: number;
  occurredAt: string;
  actor: { id: string; name: string };
  action: string;                  // for example "time_entry.updated"
  entityId: string;
  week: { isoYear: number; isoWeek: number } | null; // null for overtime corrections
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
};
type SubmittedWeek = { userId: string; userName: string; isoYear: number; isoWeek: number; submittedAt: string };
```

Every week action (`submit`, `approve`, `reject`, `reopen`, `reopen-rejected`) returns `200` with the new `TimesheetWeek`. `GET /timesheets?status=submitted` returns `SubmittedWeek[]`, oldest submit first.

Instants are ISO strings in UTC (`2026-12-01T07:00:00.000Z`).

## Manual changes (own time, open week only, always with a reason)

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /work-days` | `{ clockedInAt, clockedOutAt, reason }` | `201` |
| `PATCH /work-days/:id` | `{ clockedInAt, clockedOutAt, reason }` | `200` |
| `DELETE /work-days/:id` | `{ reason }` | `204` |
| `POST /breaks` | `{ startedAt, endedAt, reason }` | `201`, inside the work day that contains it |
| `PATCH /breaks/:id` | `{ startedAt, endedAt, reason }` | `200` |
| `DELETE /breaks/:id` | `{ reason }` | `204` |
| `POST /time-entries` | `{ startedAt, endedAt, projectId or category, reason }` | `201`, inside the work day that contains it |
| `PATCH /time-entries/:id` | `{ startedAt, endedAt, projectId or category, reason }` | `200` |
| `DELETE /time-entries/:id` | `{ reason }` | `204` |

Errors: end not after start once cut to the minute, `INVALID_TIME_RANGE` 400; end in the future, `TIME_IN_FUTURE` 400; someone else's record or an unknown id 404; `WEEK_LOCKED`, `WEEK_CHANGE_NOT_ALLOWED`, `OUTSIDE_WORK_DAY`, `WORK_DAY_NOT_EMPTY`, `TIME_OVERLAP` 409; a running record cannot be edited, `RECORD_RUNNING` 409.

## Weeks

`:userId/:isoYear/:isoWeek` names the week. A week with no timesheet row is open.

| Method and path | Who | Body | Result |
| --- | --- | --- | --- |
| `GET /timesheets/:userId/:isoYear/:isoWeek` | owner, their manager, admin | | `200` status, rejection comment, days (work days, breaks, entries, Unassigned stretches), totals per day and per project, Unassigned, target, actual, difference, manual changes with their reasons. `INVALID_WEEK` 400 |
| `POST .../submit` | owner | | `200`. `INVALID_WEEK` 400, `WEEK_IN_FUTURE` 400, `WORK_DAY_OPEN` 409, `INVALID_STATUS` 409 |
| `POST .../approve` | owner's manager, admin | | `200`, saves target and actual minutes. Own week 403, `INVALID_WEEK` 400, `INVALID_STATUS` 409 |
| `POST .../reject` | owner's manager, admin | `{ comment }` | `200`. Own week 403, `INVALID_WEEK` 400, `INVALID_STATUS` 409 |
| `POST .../reopen` | admin | `{ reason }` | `200`, approved → open. `INVALID_WEEK` 400, `INVALID_STATUS` 409 |
| `POST .../reopen-rejected` | owner | | `200`, rejected → open, the comment stays until the next submit. `INVALID_WEEK` 400, `INVALID_STATUS` 409 |
| `GET /timesheets?status=submitted` | manager, admin | | `200` submitted weeks of the team (manager) or of everyone (admin) |

## Overtime

| Method and path | Who | Body | Result |
| --- | --- | --- | --- |
| `GET /overtime/:userId` | owner, their manager, admin | | `200` balance and history: approved weeks (target, actual, difference) and corrections, oldest first |
| `POST /overtime/:userId/corrections` | admin | `{ minutes, reason }` | `201`. Target is an admin: 404 |

## Audit log and export

| Method and path | Who | Result |
| --- | --- | --- |
| `GET /audit-log` | admin | `200` `{ records, projects }`: every record with its `subject` (the user it is about), newest first, paged with `?before=<id>&limit=`, and the projects these records refer to |
| `GET /users/:userId/history` | owner, their manager, admin | `200` `{ records, projects }`: the records of the user's work days, breaks and entries, newest first, paged with `?before=<id>&limit=`, and the projects these records refer to. Target is an admin: 404 |
| `GET /exports/approved-hours.csv?month=YYYY-MM` | admin | `200` `text/csv`: employee, date, project or category, start, end, break, net. One row per entry and per Unassigned stretch, approved weeks only, Berlin times, `H:MM` |

`limit` is 50 when it is left out and at most 200. To get the next page, pass the `id` of the last record shown as `before`.
