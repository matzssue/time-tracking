# Time Tracking

## What it is

Time tracking for a construction company of about 40 people. Employees clock in and out, run project timers and take breaks on their phones. Managers approve weekly timesheets. Admins reopen approved weeks, book overtime corrections and export approved hours as CSV.

The interface has four screens: My day, My week, Team and Admin. Which of them a user sees depends on the role.

## Start in five commands

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm db:setup
pnpm dev
```

`pnpm db:setup` runs the migrations and then the demo seed. Open http://localhost:5173 and pick a user. The API runs on port 3000, and the web app proxies `/api` to it.

PostgreSQL runs in Docker on port 5433, so it does not clash with a local PostgreSQL on 5432. Node 24 and pnpm are required.

`pnpm check` runs lint, the type check and all tests. It needs the database from `docker compose` to be running. The tests use their own database (`TEST_DATABASE_URL` in `.env.example`) and empty its tables, so never point it at the development database.

## Demo users and data

The seed empties every table and fills it again, so run it only on a development database. Dates are relative to the day you run it: three weeks of history, which are two weeks ago, last week and this week up to yesterday. A week without a timesheet row is open.

| User | Role | Team | What to show |
| --- | --- | --- | --- |
| Ola Nowak | admin | none | Reopen an approved week, book an overtime correction, export CSV, read the audit log. Ola approves the weeks of the managers. She has already booked an overtime correction of +1:30 for Stefan Hoffmann. |
| Maria Schneider | manager | own | Approve or reject the submitted weeks of her team. Her own week is submitted, so only Ola can decide it. |
| Tomasz Wiśniewski | manager | own | The second team. Maria cannot open his people (404). His last week is still open. |
| Jonas Weber | employee | Maria | A night shift from Tuesday into Wednesday, which belongs to Tuesday. Last week is submitted. |
| Piotr Kowalski | employee | Maria | A forgotten clock-out, corrected by hand with a reason. The manager sees the change as old and new value. Last week is submitted. |
| Lena Fischer | employee | Maria | Part time (20 h, Monday to Wednesday). Last week is approved, so it counts in the overtime account. |
| Kamil Zieliński | employee | Tomasz | Last week is rejected with a comment. Thursday has no project, so it shows as "Unassigned". The employee can reopen it with one click. |
| Stefan Hoffmann | employee | Tomasz | The work model changes from 40 h to 32 h on Thursday of last week, so the target mixes both models. Ola booked a correction of +1:30 for him. Last week is submitted. |
| Sophie Wagner | employee | Tomasz | Works on two sites, Brückensanierung B6 and Feuerwache Nord. Last week is submitted, so Tomasz has a second week to decide. |

Two weeks ago every week is approved. Four projects exist, among them "Feuerwache Nord, Magdeburg". People are members of some of them only, so the project picker differs per user. "General" and "Meeting" are categories, not projects, and everyone can use them.

## Data model

The full model with every column is in [docs/data-model.md](docs/data-model.md). The API is in [docs/api.md](docs/api.md). The rules, with their IDs, status and tests, are in [docs/business-rules.md](docs/business-rules.md).

```mermaid
erDiagram
    users |o--o{ users : "manager_id"
    users ||--o{ project_members : has
    projects ||--o{ project_members : has
    users ||--o{ work_models : has
    users ||--o{ work_days : records
    work_days ||--o{ breaks : contains
    work_days ||--o{ time_entries : contains
    projects |o--o{ time_entries : "project_id"
    users ||--o{ timesheets : owns
    users ||--o{ overtime_corrections : "user_id"
    users ||--o{ audit_log : "actor_id, subject_user_id"
```

A work day is one clock-in to one clock-out. Breaks and entries point to their work day. A work day belongs to the Berlin date of its clock-in, and that date decides its ISO week. Net time, project totals and "Unassigned" are computed, not stored.

The constraints that carry the rules:

| Constraint | Table | What it guarantees |
| --- | --- | --- |
| `work_days_one_open_per_user` (partial unique index) | `work_days` | One open work day per user. Two simultaneous clock-ins give one 409. |
| `time_entries_one_running_per_user`, `breaks_one_running_per_user` (partial unique indexes) | `time_entries`, `breaks` | One running timer and one running break per user. |
| `work_days_no_overlap`, `breaks_no_overlap`, `time_entries_no_overlap` (exclusion constraints on `tstzrange`) | the three time tables | Records of one user never overlap. |
| `*_end_after_start`, `*_out_after_in` (checks) | the three time tables | A record has a positive length. |
| `*_whole_minutes` (checks) | the three time tables | Instants are whole minutes, so every duration is whole minutes. |
| `breaks_work_day_fk`, `time_entries_work_day_fk` (composite foreign keys on `(work_day_id, user_id)`) | `breaks`, `time_entries` | A break or entry has the same user as its work day. |
| `time_entries_project_or_category` (check) | `time_entries` | An entry has a project or a category, never both and never neither. |
| `timesheets_one_per_user_week` (unique) | `timesheets` | One timesheet per employee and ISO week. |
| `timesheets_fields_match_status` (check) | `timesheets` | Which columns are filled in each status. An approved week has its saved totals, a rejected week has a comment, an open week has no decision. |
| `timesheets_not_own_decision` (check) | `timesheets` | Nobody approves or rejects their own week. |
| `overtime_corrections_reason_present`, `overtime_corrections_not_zero`, `overtime_corrections_not_own` (checks) | `overtime_corrections` | A correction has a reason and a size, and nobody books one on their own account. |
| `audit_log_reason_required` (check) | `audit_log` | Manual changes, rejections, admin reopens and corrections always carry a reason. |
| `audit_log_append_only` (trigger) | `audit_log` | An update or a delete of an audit record raises an error. |
| `users_manager_only_for_employees` (check) | `users` | Every employee has one manager. Managers and admins have none. |

Fixed value lists (role, status, category, audit action) are `text` with a check, not PostgreSQL enums, because a value can be added with a plain migration.

## Architecture in brief

```
apps/api         Fastify API, Drizzle schema and migrations, seed
apps/web         React and Vite, SCSS
packages/shared  Zod schemas used by both apps, and all time logic
```

Everything about dates, days, weeks and durations lives in `packages/shared/src/time`. It uses Temporal (`temporal-polyfill`) and the `Europe/Berlin` zone. Day and week boundaries are computed there, never in SQL and never in the browser. Timestamps are stored as `timestamptz` in UTC. The API modules are `routes.ts` (HTTP and Zod) and `service.ts` (the rules) per feature.

A change to time data runs like this:

1. The route checks the session and the role. The role check comes before any record is loaded.
2. The service opens one transaction.
3. It locks the owner's user row with `lockOwner`: `select ... from users where id = $owner for no key update`. All changes of one owner queue behind this lock, so rules that span tables hold under concurrent requests. For example, "a running timer needs an open work day" and "the week is open".
4. It reads "now" from the clock after the lock, so queued changes of one user get times in order.
5. It checks the rules, writes the change and writes the audit record, all in the same transaction. If any step fails, nothing is saved.

The lock is `for no key update` and not `for update`. Every insert that references a user (an entry's `user_id`, `decided_by`, the audit `actor_id`) takes a `for key share` lock on that user row. `for update` blocks those inserts, so a manager approving a week would wait for the manager's own clock-in. `for no key update` still queues all changes of one owner but lets those inserts through.

Reads that need several queries to agree (week view, CSV export) run in one read-only `repeatable read` transaction, so they see one snapshot.

## Decisions and why

Authorization

- Someone else's data returns 404, not 403, also when the record does not exist, so the API does not reveal what exists. 403 is only for actions the role can never do: a manager approving or rejecting their own week, a non-admin calling an admin action, an admin recording time. The role is checked before any record is loaded, so a 403 never reveals that a record exists. The same rule applies on every endpoint (R-4.7.6, R-4.7.7).
- An admin has no time data, so every time data endpoint (week, history, overtime) answers 404 for an admin as the target (O-14).
- A manager reads their team. Every employee has one manager (`manager_id`), and project membership is separate (O-1). An admin approves and rejects the weeks of managers and any other submitted week (O-2, O-22).

Corrections

- Only the owner changes their time data (work days, breaks, entries). Only in an open week, always with a reason, and always with an audit record that holds the old and new values (O-4). A manager changes nothing. A manager approves or rejects and sees the manual changes as old and new value with the reason.
- An admin does not change time data. An admin reopens an approved week and books overtime corrections. To fix an approved week, the admin reopens it and the employee corrects it (O-10).
- A rejected week goes back to open with one click by the owner. The manager's comment stays until the next submit, so the employee sees what to fix (O-13, O-28). Only an open week can be changed.
- The admin does not record time. The admin is an office role without a work model, so nobody has to approve an admin's week (O-14). Time recording and submit return 403 for an admin.
- An edit that would move a record into another week is refused with 409 `WEEK_CHANGE_NOT_ALLOWED`. The employee deletes the record and adds a new one (O-25). Only closed records are edited. A running one is stopped first. A work day with breaks or entries cannot be deleted (O-26).
- Project membership is checked only when an entry gets a project it did not have before: a new entry, or an edit that changes the project. An entry keeps a project the user has since left (O-29).

Time

- Timestamps are stored to the minute, so every duration is a whole number of minutes. A timer, break or work day that stops in the minute it started has zero length. It is deleted and logged as `discarded`, without a reason (O-6).
- A night shift belongs to the clock-in date, with all its breaks and entries (O-8, O-24). That way day totals, project totals and "Unassigned" add up, and one week lock covers the whole shift.
- In the forms, a time earlier than the clock-in is on the next day and shown as "(+1)". A time equal to the clock-in stays on the same day. A time that the clock change skips or repeats is refused, not guessed. An untouched field keeps its saved instant.
- One day may have several work days. They never overlap, and the net time of a day is the sum over the work days that start on it (O-18). An entry may overlap a break, and the break is subtracted (O-19).
- The weekly target is divided by the number of working weekdays. When it does not divide evenly, the first working days get one extra minute. Each day uses the work model valid on that day, and days before the first model have a target of 0 (O-11). Public holidays do not reduce the target (O-23).
- A week can be submitted before it ends, but not while it has an open work day (O-12). A week that has not started returns 400 `WEEK_IN_FUTURE` (O-27).
- Clocking in, starting a timer or a break in a week that is not open returns 409 `WEEK_LOCKED` (O-20). Clock-out, timer stop and break end do not check the week lock, so a running record can always be ended (O-12).
- Starting a timer during a break ends the break in the same transaction (O-17).

Timesheets and overtime

- Actual time is the net work day (clock-out minus clock-in minus breaks). Time in a work day that no entry covers is "Unassigned": its own line on the week and in the CSV, so the project totals add up to the day and payroll gets every hour (O-3).
- Approving a week saves its target and actual minutes. The overtime balance is the sum of the saved differences plus the corrections. A later change of a work model does not change an approved week (O-15, R-4.5.9). In an approved week, the daily targets shown come from the current model, and the saved week total is the source of truth.
- A reopened week returns to open (O-9). The saved totals are cleared on reopen and saved again at the next approval.
- Work models have no API. They come from the seed (O-15).

Status codes (O-21)

- 400 when the request itself is wrong (end before start, entry in the future). 409 when it conflicts with stored data (overlap, locked week). 404 for a project the employee is not a member of.
- The constraint names are mapped to error codes in `apps/api/src/errors.ts`. Deadlocks and serialization failures (`40P01`, `40001`) become 409 `CONCURRENT_CHANGE`.

API responses

- Responses name every project they refer to: the week view, and the audit log and the history as `{ records, projects }`. A manager or admin sees project names without being a member. `GET /projects` stays 403 for an admin, who records no time (O-14).
- The audit log and the history are paged with `before` and `limit` (default 50, maximum 200). The history of a user covers work days, breaks and entries, not week decisions or corrections.
- The week view's manual changes leave out the records of discarded running entries.

CSV export (O-7, O-16)

- Only approved weeks are exported, and only the days of the chosen month, with the month bounds in Berlin. A week that spans two months is split by day.
- One row per entry, plus one "Unassigned" row for each stretch of a work day that no entry covers. Start and end are in Berlin time, break is the breaks inside the row's span, and durations are `H:MM`.
- The file starts with a header row and a UTF-8 BOM and uses CRLF line ends, so Excel opens it. The response has a `Content-Disposition` header. A cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'`, against formula injection.

Web app

- No router library. The app uses hash routes (`#/today`, `#/week`, `#/team`, `#/admin`), because there are few routes and nothing needs server-side paths.
- SCSS with BEM names and CSS variables for the design tokens, one file per component. No CSS framework and no component library.

## Left out on purpose

- Public holidays. They do not reduce the target hours (O-23).
- Editing work models. They come from the seed, and there is no API.
- Real authentication. A dev login that sets a signed cookie was enough for the task.
- Offline use.
- Translations. The interface is in English.

## Known weaknesses

- Turning the server clock back between a start and a stop gives 400 until the time catches up with the start.
- A work day has no length limit. A forgotten clock-out gives, for example, 24.5 h. The manager sees it when approving, and the owner corrects it. A database limit would stop someone who forgot to clock out from clocking out at all.
- An overtime correction is not idempotent: sending it twice books it twice. The UI disables the button while the request is sent.
- The session cookie is signed but carries no expiry of its own. `maxAge` is 7 days and `secure` is on in production, but a copied cookie stays valid. Real sessions were out of scope.
- Submit, approve, reject and reopen show only in the admin's full audit log, not in an employee's history.
- The time input shows AM/PM in an en-US browser, because `<input type="time">` follows the device locale.
- `users.manager_id` is not checked by the database to point to a manager. Only the seed writes it.
- A time in the hour that the October clock change repeats cannot be typed in the forms, because it is ambiguous. A running timer records such times correctly.
- PostgreSQL 18 reports `23001` for `ON DELETE RESTRICT`, which the API maps to 409. A request with a bad query gets Fastify's 400 before the role check's 403.

## Helper libraries

- `@fastify/cookie`: signs and reads the session cookie.
- `fastify-type-provider-zod`: validates requests and responses with the Zod schemas from `packages/shared`, and gives the routes their types.
- `pg`: the PostgreSQL driver that Drizzle uses.
- `temporal-polyfill`: Temporal for dates, zones and durations. It handles the Berlin day, the ISO week and the clock change without hand-made date maths.
- `sass`: compiles the SCSS of the web app.
- `tsx`: runs the TypeScript API and the seed without a build step (development only).
- `drizzle-kit`: generates and applies the Drizzle migrations (development only).
- ESLint, `typescript-eslint` and Prettier: lint and format (development only).

The mandatory stack (Fastify, Drizzle, React, Vite, Zod, Vitest) is not listed again.

## Tests

`pnpm test` runs 456 tests in 49 files. The numbers are from the last run on this branch.

- Unit tests for the calculations in `packages/shared/src`: day and week boundaries, clock changes, ISO week 53, targets, net time, overtime balance and `H:MM` formatting. A few unit tests also cover pure helpers in the API and the web app (CSV cells, field changes, routes, live net time).
- Database tests in `apps/api/test/db`: one file per migration. They insert rows directly and check that the constraints reject what they must.
- API tests in `apps/api/test`: through `app.inject()` against a real PostgreSQL. They cover each endpoint, the 401, 403 and 404 cases and the audit records.
- Concurrency tests: two simultaneous clock-ins give one 200 and one 409. Two parallel overlapping entries give one 409. Two simultaneous approvals give one success. Two connections inserting open work days directly, without the lock, still give one success. A last test holds the owner lock in one transaction and shows that an approval waits for it.

Test names start with the rule ID, for example `R-4.1.3`. [docs/business-rules.md](docs/business-rules.md) lists the test files for each rule.

To run a part of the suite, use `pnpm vitest run <path>`.

## AI tools

The project was built with Claude Code. The agents, skills and path rules are in `.claude/`: the agents are `implementer`, `test-writer`, `code-reviewer` and `docs-writer`.

- The tests for business rules and authorization were written from `docs/business-rules.md` before the implementation, by a separate test agent that did not read the implementation.
- Every feature was reviewed by a separate review agent before it landed.
- The result was also checked by hand, including in the browser at 360 px and 1280 px.
- The developer approved every commit.

## License

The code is shared only for evaluation in a recruitment process. Any other use needs the author's written permission. See [LICENSE](LICENSE).
