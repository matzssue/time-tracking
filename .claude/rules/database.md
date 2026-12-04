---
paths: ["apps/api/src/db/**", "apps/api/drizzle/**", "apps/api/drizzle.config.ts", "docker-compose.yml", "docker/**"]
---

# Database (PostgreSQL + Drizzle)

## Invariants belong in the database

The application checks rules to give good error messages. The database guarantees them, so two parallel requests can never break them. The full model is in `docs/data-model.md`.

| Rule | How the database enforces it |
| --- | --- |
| one open work day per user | `work_days_one_open_per_user`: partial unique index on `user_id` where `clocked_out_at is null` |
| work days of a user do not overlap | `work_days_no_overlap`: `exclude using gist (user_id with =, tstzrange(clocked_in_at, clocked_out_at) with &&)` |
| one running timer per user | `time_entries_one_running_per_user`: partial unique index on `user_id` where `ended_at is null` |
| one running break per user | `breaks_one_running_per_user`: the same on breaks |
| entries of a user do not overlap | `time_entries_no_overlap`: `exclude using gist (user_id with =, tstzrange(started_at, ended_at) with &&)` with `btree_gist` |
| breaks of a user do not overlap | `breaks_no_overlap`: the same on breaks |
| end after start | `check (ended_at is null or ended_at > started_at)` on work days, entries and breaks |
| whole minutes | `check (extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0))` on work days, entries and breaks |
| a break or entry belongs to a work day of the same user | composite foreign key `(work_day_id, user_id)` to `work_days (id, user_id)`, with `unique (id, user_id)` on `work_days` as its target |
| an entry has a project or a category, not both | `time_entries_project_or_category`: `check (num_nonnulls(project_id, category) = 1)` |
| one timesheet per user and ISO week | `timesheets_one_per_user_week`: unique `(user_id, iso_year, iso_week)` |
| valid role, status, category, action | `text` with a check, not a Postgres enum: a named `check (... in (...))` for role, category and action; the status by `timesheets_fields_match_status`, where no branch matches an unknown status |
| valid ISO week | `check (iso_week between 1 and 53)` |
| each status has the right columns filled | `timesheets_fields_match_status`: one check for all four statuses (comment, `submitted_at`, `decided_by`, `decided_at` and the saved totals) |
| nobody decides on their own week | `timesheets_not_own_decision`: `check (decided_by is null or decided_by <> user_id)` |
| nobody books a correction on their own account | `overtime_corrections_not_own`: `check (booked_by <> user_id)` |
| nobody is their own manager | `users_not_own_manager`: `check (manager_id is null or manager_id <> id)` |
| one work model per user and start date | `work_models_one_per_start_date`: unique `(user_id, valid_from)` |
| a reason is present where it is required | `audit_log_reason_required`, `overtime_corrections_reason_present` |
| the week of an audit record is complete or empty | `audit_log_week_pair`: `check ((iso_year is null) = (iso_week is null))` |
| audit log is append-only | trigger `audit_log_append_only` that raises on `update` and `delete` |
| references | foreign keys, all `on delete restrict`. There is no foreign key from entries to `project_members`, so leaving a project does not touch old entries |

- Name every constraint and index explicitly (`work_days_one_open_per_user`). The API maps constraint names to error codes.
- NOT NULL is the default for every column. A column is nullable only when the data model says so. A CHECK passes when its result is NULL, UNIQUE treats NULLs as different and a foreign key with a NULL column is not checked. So a condition that means "filled" says `is not null` explicitly: `length(trim(reason)) > 0` alone passes for NULL.
- The exclusion constraint on entries also rejects a second running timer (open ranges overlap), so that can arrive as `23P01` instead of `23505`. Both map to the same 409.
- Rules that span tables (an entry lies inside a work day, a change to a week that is not open) are checked in the service, inside the transaction that holds the owner lock.

## Columns

- `snake_case` names in SQL, `camelCase` in TypeScript (Drizzle `casing: "snake_case"`).
- Instants are `timestamp with time zone`, always UTC, cut to the whole minute. Calendar dates in the company time zone are `date`.
- Primary keys: `uuid` with `default gen_random_uuid()`. The audit log uses `bigint generated always as identity` (Drizzle `mode: "number"`), so `order by id` is the order things happened.
- Fixed value lists are `text` with a check, not enums. The values live in one constant in `packages/shared`, used for the Drizzle type (`text({ enum })`) and for the check. Enum values cannot be removed, and a new one cannot be used in the transaction that adds it.
- No `created_at` or `updated_at`. The audit log holds who changed what and when. Business instants come from the injected clock, never from `now()` in SQL.
- Durations are not stored when they can be computed from start and end. The one exception: approving a week saves its `target_minutes` and `actual_minutes`, so a later change of a work model cannot change an approved week. The deciding user is `decided_by` (approve and reject), with `decided_at`.
- Raw SQL inside `check()` and `.where()` uses the SQL column names (`clocked_out_at`), not the TypeScript ones.

## Audit log

- Columns: `id` (bigint identity), `occurred_at`, `actor_id`, `action`, `entity_id`, `subject_user_id`, `iso_year` and `iso_week` (NULL only for overtime corrections), `old_value` and `new_value` as `jsonb`, `reason`.
- There is no `entity_type`. The action name is prefixed with the table it describes (`work_day.`, `break.`, `time_entry.`, `timesheet.`, `overtime.`), so the prefix says what `entity_id` points to. The allowed names are in `audit_log_action_valid`.
- A timer, break or work day that ends in the minute it started is deleted and logged as `*.discarded`. It needs no reason. Created, updated and deleted actions, `timesheet.rejected`, `timesheet.reopened` and `overtime.corrected` need one (`audit_log_reason_required`).
- Indexes: `(subject_user_id, iso_year, iso_week)` and `(entity_id)`.
- No foreign key to the entity it describes. Deleting an entry must not touch its history, and the append-only trigger would block a cascade anyway.

## Migrations

- The schema is defined in TypeScript. SQL is generated with `pnpm db:generate` (drizzle-kit).
- Things drizzle-kit cannot express go into a custom migration created with `pnpm db:generate --custom`: the exclusion constraints, the append-only trigger and extensions. A later change to a column used by one of them is written by hand.
- Read every generated SQL file before committing it.
- **Never edit a migration that is committed.** Fix forward with a new migration. A hook blocks edits to committed files in `apps/api/drizzle`.
- Migrations run with `pnpm db:migrate`, never with `drizzle-kit push`.
- Each table arrives in the migration of the feature that needs it. The order is in `docs/data-model.md`.

## Queries

- Use the Drizzle query builder. Raw SQL only through the `sql` template, which parameterises values. Never build SQL with string concatenation.
- Day and week boundaries always come from `packages/shared/src/time`, never from SQL date functions.
