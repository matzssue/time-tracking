---
paths: ["apps/api/src/db/**", "apps/api/drizzle/**", "apps/api/drizzle.config.ts", "docker-compose.yml", "docker/**"]
---

# Database (PostgreSQL + Drizzle)

## Invariants belong in the database

The application checks rules to give good error messages. The database guarantees them, so two parallel requests can never break them.

| Rule | How the database enforces it |
| --- | --- |
| one open work day per user | partial unique index on `user_id` where `clocked_out_at is null` |
| work days of a user do not overlap | `exclude using gist (user_id with =, tstzrange(clocked_in_at, clocked_out_at) with &&)` |
| one running timer per user | partial unique index on `user_id` where `ended_at is null` |
| one running break per user | partial unique index on `user_id` where `ended_at is null` |
| entries of a user do not overlap | `exclude using gist (user_id with =, tstzrange(started_at, ended_at) with &&)` with `btree_gist` |
| breaks of a user do not overlap | the same exclusion constraint on breaks |
| end after start | `check (ended_at is null or ended_at > started_at)` on work days, entries and breaks |
| an entry has a project or a category, not both | `check (num_nonnulls(project_id, category) = 1)` |
| one timesheet per user and ISO week | unique index on `(user_id, iso_year, iso_week)` |
| valid status, valid ISO week | `check` constraints or a Postgres enum, `check (iso_week between 1 and 53)` |
| a rejected week has a comment | `check (status <> 'rejected' or rejection_comment is not null)` |
| nobody approves their own week | `check (approved_by is null or approved_by <> user_id)` |
| an approved week has its saved totals | `check (status <> 'approved' or (target_minutes is not null and actual_minutes is not null))` |
| nobody is their own manager | `check (manager_id is null or manager_id <> id)` |
| one work model per user and start date | unique index on `(user_id, valid_from)` |
| audit log is append-only | trigger that raises on `update` and `delete` |
| references | foreign keys with an explicit `on delete` (usually `restrict`) |

- Name every constraint and index explicitly (`work_days_one_open_per_user`). The API maps constraint names to error codes.
- The exclusion constraint on entries also rejects a second running timer (open ranges overlap), so that can arrive as `23P01` instead of `23505`. Both map to the same 409.
- Rules that span tables (an entry lies inside a work day, a change to a week that is not open) are checked in the service, inside the transaction that holds the user lock.

## Columns

- `snake_case` names in SQL, `camelCase` in TypeScript (Drizzle `casing: "snake_case"`).
- Instants are `timestamp with time zone`, always UTC, cut to the whole minute. Calendar dates in the company time zone are `date`.
- Primary keys: `uuid` with `default gen_random_uuid()`.
- Every table has `created_at`. Tables that change have `updated_at`.
- Durations are not stored when they can be computed from start and end. The one exception: approving a week saves its `target_minutes` and `actual_minutes`, so a later change of a work model cannot change an approved week.

## Audit log

- Columns: `actor_id`, `occurred_at`, `action`, `entity_type`, `entity_id`, `subject_user_id`, `old_value` and `new_value` as `jsonb`, `reason`.
- No foreign key to the entity it describes. Deleting an entry must not touch its history, and the append-only trigger would block a cascade anyway.

## Migrations

- The schema is defined in TypeScript. SQL is generated with `pnpm db:generate` (drizzle-kit).
- Things drizzle-kit cannot express (exclusion constraints, triggers, extensions) go into a custom migration created with `pnpm db:generate --custom`.
- Read every generated SQL file before committing it.
- **Never edit a migration that is committed.** Fix forward with a new migration. A hook blocks edits to committed files in `apps/api/drizzle`.
- Migrations run with `pnpm db:migrate`, never with `drizzle-kit push`.

## Queries

- Use the Drizzle query builder. Raw SQL only through the `sql` template, which parameterises values. Never build SQL with string concatenation.
- Day and week boundaries always come from `packages/shared/src/time`, never from SQL date functions.
