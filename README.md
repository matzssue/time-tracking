# Time Tracking

## What it is

Time tracking for a construction company of about 40 people. Employees clock in and out, run project timers and take breaks on their phones. Managers approve weekly timesheets. Admins reopen approved weeks, book overtime corrections and export approved hours as CSV.

There are four screens: My day, My week, Team and Admin. The role decides which ones you see.

## Start in five commands

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm db:setup
pnpm dev
```

You need Node 24, pnpm and Docker. `pnpm db:setup` runs the migrations and the demo seed. Then open http://localhost:5173 and pick a user. The API runs on port 3000, and the web app proxies `/api` to it. PostgreSQL listens on port 5433, so it does not clash with a local one on 5432.

`pnpm check` runs lint, the type check and all tests. It needs the database to be running. The tests empty the tables of their own database (`TEST_DATABASE_URL`), so never point that at the development database.

## Demo users and data

The seed empties every table first, so run it only on a development database. It creates three weeks of history relative to today: two weeks ago, last week and this week up to yesterday. There are four projects, and each person is a member of only some of them.

| User | Role | Team | What to show |
| --- | --- | --- | --- |
| Ola Nowak | admin | none | Reopen an approved week, book an overtime correction, export CSV, read the audit log. Ola also approves the managers' weeks. |
| Maria Schneider | manager | own | Approve or reject the submitted weeks of her team. Her own week is submitted, so only Ola can decide it. |
| Tomasz Wiśniewski | manager | own | The second team. Maria cannot open his people (404). His last week is still open. |
| Jonas Weber | employee | Maria | A night shift from Tuesday into Wednesday, which belongs to Tuesday. Last week is submitted. |
| Piotr Kowalski | employee | Maria | A forgotten clock-out, corrected by hand with a reason. The manager sees the old and new value. Last week is submitted. |
| Lena Fischer | employee | Maria | Part time (20 h, Monday to Wednesday). Last week is approved, so it counts in the overtime account. |
| Kamil Zieliński | employee | Tomasz | Last week is rejected with a comment. Thursday has no project, so it shows as "Unassigned". The week reopens with one click. |
| Stefan Hoffmann | employee | Tomasz | The work model changes from 40 h to 32 h on Thursday of last week. Has an overtime correction of +1:30. Last week is submitted. |
| Sophie Wagner | employee | Tomasz | Works on two sites. Last week is submitted, so Tomasz has a second week to decide. |

Two weeks ago every week is approved. A week without a timesheet row is open.

## Data model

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

A work day runs from one clock-in to one clock-out. Breaks and time entries belong to it. Net time, project totals and "Unassigned" are computed, not stored.

The rules that must never break live in the database:

| Constraint | What it guarantees |
| --- | --- |
| `work_days_one_open_per_user` (partial unique index) | One open work day per user. Two simultaneous clock-ins give one 409. |
| `time_entries_one_running_per_user`, `breaks_one_running_per_user` (partial unique indexes) | One running timer and one running break per user. |
| `work_days_no_overlap`, `breaks_no_overlap`, `time_entries_no_overlap` (exclusion constraints on `tstzrange`) | Records of one user never overlap. |
| `*_end_after_start`, `*_out_after_in`, `*_whole_minutes` (checks) | Every record has a positive length in whole minutes. |
| `breaks_work_day_fk`, `time_entries_work_day_fk` (composite foreign keys on `(work_day_id, user_id)`) | A break or entry has the same user as its work day. |
| `time_entries_project_or_category` (check) | An entry has either a project or a category. |
| `timesheets_one_per_user_week` (unique) | One timesheet per employee and ISO week. |
| `timesheets_fields_match_status` (check) | An approved week has saved totals, a rejected week has a comment, an open week has no decision. |
| `timesheets_not_own_decision` (check) | Nobody approves or rejects their own week. |
| `overtime_corrections_reason_present`, `overtime_corrections_not_zero`, `overtime_corrections_not_own` (checks) | A correction has a reason and a size, and nobody books one on their own account. |
| `audit_log_reason_required` (check) | Manual changes, rejections, admin reopens and corrections need a reason. |
| `audit_log_append_only` (trigger) | Audit records cannot be updated or deleted. |
| `users_manager_only_for_employees` (check) | Every employee has one manager. Managers and admins have none. |

Roles, statuses, categories and audit actions are `text` with a check, not PostgreSQL enums, because a plain migration can add a value.

More detail: [data model](docs/data-model.md), [API](docs/api.md), [business rules](docs/business-rules.md) with their IDs, status and tests.

## Architecture in brief

```
apps/api         Fastify API, Drizzle schema and migrations, seed
apps/web         React and Vite, SCSS
packages/shared  Zod schemas used by both apps, and all time logic
```

All date, week and duration logic is in `packages/shared/src/time` and uses Temporal with the `Europe/Berlin` zone. Day and week boundaries are never computed in SQL or in the browser. Timestamps are stored as `timestamptz` in UTC. Each API feature has `routes.ts` (HTTP and Zod) and `service.ts` (the rules).

A change to time data runs like this:

1. The route checks the session and the role, before any record is loaded.
2. The service opens one transaction and locks the owner's user row (`lockOwner`). All changes of one person wait in line, so rules that span several tables also hold under concurrent requests.
3. It reads "now" after the lock, so queued changes get times in order.
4. It checks the rules, writes the change and writes the audit record. If any step fails, nothing is saved.

The lock is `for no key update`, not `for update`. Inserting a row that references a user takes a `for key share` lock on that user, and `for update` would block it. A manager approving a week would then wait for the manager's own clock-in.

The week view and the CSV export need several queries to agree, so they run in a read-only `repeatable read` transaction. Constraint violations, deadlocks and serialization failures are turned into 409 errors in `apps/api/src/errors.ts`.

## Questions the task left open

These are the points where I had to decide myself. The full list is under "Open points" in [business rules](docs/business-rules.md).

| Question | What I decided | Why |
| --- | --- | --- |
| Who is a manager's team? | Each employee has one manager. Project membership is separate. | Someone who works on two projects still has one person who approves the week. |
| Who approves a manager's week? | An admin, who can also decide any other submitted week. | Nobody approves their own hours. |
| Does the admin record time? | No. | The admin is an office role without a work model, so nobody has to approve an admin's week. |
| Who can correct recorded time? | Only the owner, in an open week, with a reason. The manager approves or rejects. An admin can reopen an approved week. | It stays clear who changed what, and the audit log keeps the old and new value. |
| What counts as actual time? | The net work day. Time that no entry covers is "Unassigned", on the week and in the CSV. | The task defines net time this way, project totals add up to the day, and payroll gets every hour. |
| Which day does a night shift belong to? | The clock-in date, with all its breaks and entries. | Totals add up, and one week lock covers the whole shift. |
| What if the work model changes later? | Approving a week saves its target and actual minutes. The overtime balance uses the saved values. | An approved week must never change on its own. The daily targets shown for it still follow the current model. |
| How precise are timestamps? | Whole minutes. A record that stops in the minute it started is deleted and logged as `discarded`. | Totals have no rounding surprises. |
| Can a week be submitted early? | Yes, before Sunday, but not with an open work day and not before the week starts. | Someone who is done on Friday should not have to wait for Sunday. |
| Do public holidays reduce target hours? | No. | I left them out to keep the scope small. |

## Decisions and why

**404 for someone else's data.** It is 404 also when the record does not exist, so the API does not reveal what exists. 403 is only for actions a role can never do: a manager deciding their own week, a non-admin calling an admin action, an admin recording time. The role is checked before any record is loaded, so a 403 reveals nothing either. Asking for an admin's time data gives 404, because an admin has none.

**400 or 409.** 400 means the request itself is wrong, for example the end is before the start. 409 means it conflicts with stored data, for example an overlap or a locked week. A project you are not a member of is 404.

**Locked weeks.** Only an open week can be changed, and clocking in or starting a timer or break in any other week returns 409. Clock-out, timer stop and break end skip this check, so a running record can always be ended. The owner of a rejected week reopens it with one click and still sees the manager's comment.

**Corrections stay in their week.** An edit that would move a record into another week is refused. The employee deletes it and adds a new one, so one change never touches two weekly locks.

**Time in forms.** A time earlier than the clock-in means the next day and is shown as "(+1)". A time that the clock change skips or repeats is refused, not guessed.

**Weekly target.** It is split over the working weekdays, and any leftover minutes go to the first days. Each day uses the work model valid on that day.

**CSV export.** Only approved weeks, and only the days of the chosen month in Berlin time. One row per entry and per "Unassigned" stretch. The file opens in Excel (UTF-8 BOM, CRLF), and cells that look like formulas are escaped.

**Web app.** Hash routes instead of a router library, because there are only a few screens. SCSS with BEM names and CSS variables, without a CSS framework or component library.

## Left out on purpose

- Public holidays.
- Editing work models. They come from the seed.
- Real authentication. A dev login sets a signed cookie, as the task allows.
- Offline use.
- Translations. The interface is in English.

## Known weaknesses

- A work day has no length limit, so a forgotten clock-out can give 24.5 h. The manager sees it when approving and the employee corrects it. A hard limit would stop that person from clocking out at all.
- An overtime correction sent twice is booked twice. The UI only disables the button while sending.
- The session cookie lasts 7 days in the browser but has no expiry of its own, so a copied cookie stays valid.
- A time in the hour repeated by the October clock change cannot be typed in a form. The running timer records it correctly.
- An employee's history shows changes to work days, breaks and entries, but not week decisions or corrections. Only the admin's audit log shows those.
- The database does not check that `manager_id` points to a manager. Only the seed writes it.
- If the server clock is turned back while something is running, stopping it returns 400 until the clock catches up.
- Time inputs follow the device language, so an en-US browser shows AM/PM.
- A request with a bad query gets 400 before the role check can answer 403.

## Helper libraries

- `@fastify/cookie`: signs and reads the session cookie.
- `fastify-type-provider-zod`: validates requests and responses with the shared Zod schemas and types the routes.
- `pg`: the PostgreSQL driver that Drizzle uses.
- `temporal-polyfill`: dates, time zones and durations without hand-made date maths.
- `sass`: compiles the SCSS of the web app.
- `tsx`: runs the TypeScript API and the seed without a build step (development only).
- `drizzle-kit`: generates and applies the migrations (development only).
- ESLint, `typescript-eslint` and Prettier: lint and format (development only).

## Tests

`pnpm test` runs 456 tests in 49 files. Test names start with the rule ID, for example `R-4.1.3`.

- Unit tests for the calculations: day and week boundaries, clock changes, ISO week 53, targets, net time, overtime and `H:MM`, plus a few pure helpers in the apps.
- Database tests: one file per migration, checking that the constraints reject what they must.
- API tests against a real PostgreSQL: every endpoint, the 401, 403 and 404 cases and the audit records.
- Concurrency tests: two simultaneous clock-ins, overlapping entries and approvals each give exactly one success. One test inserts without the lock to show the database alone holds the rule, and one shows that an approval waits for the owner lock.

To run a part of the suite, use `pnpm vitest run <path>`.

## AI tools

I built this with Claude Code. The agents, skills and path rules are in `.claude/`.

- Tests for business rules and authorization were written from `docs/business-rules.md` before the implementation, by a separate test agent that did not read the code.
- A separate review agent checked every feature before it landed.
- The result was also checked by hand, including in the browser at 360 px and 1280 px.
- I approved every commit.

## License

The code is shared only for evaluation in a recruitment process. Any other use needs the author's written permission. See [LICENSE](LICENSE).
