# Data model

PostgreSQL 18, Drizzle ORM. This is the model as it will be built. Every table arrives with the feature that needs it (see the migrations plan at the end).

## Conventions

- Instants are `timestamptz`, stored in UTC and cut to the whole minute. Every duration is then a whole number of minutes (O-6).
- Local dates and ISO weeks are computed in TypeScript (`packages/shared/src/time`, Temporal, Europe/Berlin), never in SQL. The one stored local date is `work_models.valid_from`.
- Primary keys are `uuid default gen_random_uuid()`, except the audit log.
- Every constraint and index has an explicit name. The API maps constraint names to error codes.
- Every foreign key is `on delete restrict`.

**NOT NULL is the default.** A column is nullable only when this page says so. In PostgreSQL a CHECK passes when its result is NULL, UNIQUE treats NULLs as different, and a foreign key with a NULL column is not checked. Without NOT NULL most constraints below would quietly stop working. For the same reason, every check that means "this column is filled" says `is not null` explicitly.

**Fixed value lists are `text` with a check** (`role`, `status`, `category`, `action`), not PostgreSQL enums. The guarantee is the same, there is one pattern everywhere, and adding a value later is a plain migration. Enum values cannot be removed, and a new enum value cannot be used in the transaction that adds it, which breaks Drizzle's migrator. The allowed values live in one constant in `packages/shared`. Drizzle uses it for the TypeScript type (`text({ enum })`) and for the check.

**No `created_at` or `updated_at`.** Every change to time data is in the audit log with who, when and why. Business instants (`clocked_in_at`, `submitted_at`, `decided_at`, `booked_at`, `occurred_at`) come from the injected clock, never from `now()` in SQL.

## Diagram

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
    users |o--o{ timesheets : "decided_by"
    users ||--o{ overtime_corrections : "user_id"
    users ||--o{ overtime_corrections : "booked_by"
    users ||--o{ audit_log : "actor_id"
    users ||--o{ audit_log : "subject_user_id"

    users {
        uuid id PK
        text name
        text role
        uuid manager_id FK "null"
    }
    projects {
        uuid id PK
        text name
    }
    project_members {
        uuid project_id PK
        uuid user_id PK
    }
    work_models {
        uuid id PK
        uuid user_id FK
        date valid_from
        integer weekly_minutes
        smallint_array working_weekdays
    }
    work_days {
        uuid id PK
        uuid user_id FK
        timestamptz clocked_in_at
        timestamptz clocked_out_at "null"
    }
    breaks {
        uuid id PK
        uuid user_id FK
        uuid work_day_id FK
        timestamptz started_at
        timestamptz ended_at "null"
    }
    time_entries {
        uuid id PK
        uuid user_id FK
        uuid work_day_id FK
        uuid project_id FK "null"
        text category "null"
        timestamptz started_at
        timestamptz ended_at "null"
    }
    timesheets {
        uuid id PK
        uuid user_id FK
        smallint iso_year
        smallint iso_week
        text status
        timestamptz submitted_at "null"
        uuid decided_by FK "null"
        timestamptz decided_at "null"
        text rejection_comment "null"
        integer target_minutes "null"
        integer actual_minutes "null"
    }
    overtime_corrections {
        uuid id PK
        uuid user_id FK
        integer minutes
        text reason
        uuid booked_by FK
        timestamptz booked_at
    }
    audit_log {
        bigint id PK
        timestamptz occurred_at
        uuid actor_id FK
        text action
        uuid entity_id
        uuid subject_user_id FK
        smallint iso_year "null"
        smallint iso_week "null"
        jsonb old_value "null"
        jsonb new_value "null"
        text reason "null"
    }
```

`audit_log.entity_id` has no foreign key, so it is not drawn as a relation.

## Tables

### users

| column | type |
| --- | --- |
| id | uuid, primary key |
| name | text |
| role | text |
| manager_id | uuid, **null**, foreign key to `users` |

| Constraint | Definition | Why |
| --- | --- | --- |
| `users_role_valid` | `check (role in ('employee', 'manager', 'admin'))` | A fixed list of roles. |
| `users_manager_only_for_employees` | `check ((role = 'employee') = (manager_id is not null))` | Every employee has exactly one manager. Managers and admins have none, because a manager's week is approved by an admin (O-2). Both sides are booleans that are never NULL, so the comparison is safe. |
| `users_not_own_manager` | `check (manager_id is null or manager_id <> id)` | Not implied by the check above for employees. |

Known weakness: the database does not check that `manager_id` points to a manager. That needs a trigger or a second table. The seed is the only writer.

### projects

| column | type |
| --- | --- |
| id | uuid, primary key |
| name | text |

| Constraint | Definition | Why |
| --- | --- | --- |
| `projects_name_unique` | unique `(name)` | Two projects with one name cannot be told apart in a picker or in the CSV. |

### project_members

| column | type |
| --- | --- |
| project_id | uuid, foreign key to `projects` |
| user_id | uuid, foreign key to `users` |

| Constraint | Definition | Why |
| --- | --- | --- |
| `project_members_pkey` | primary key `(project_id, user_id)` | A user is a member of a project once. |

The service checks membership when a timer starts or an entry is saved. A missing membership returns 404 (O-21). There is no foreign key from `time_entries` to this table. It would tie old entries to the current membership, so nobody could leave a project they had booked time on.

### work_models

| column | type |
| --- | --- |
| id | uuid, primary key |
| user_id | uuid, foreign key to `users` |
| valid_from | date |
| weekly_minutes | integer |
| working_weekdays | smallint[] |

| Constraint | Definition | Why |
| --- | --- | --- |
| `work_models_one_per_start_date` | unique `(user_id, valid_from)` | "The model valid on a day" must have one answer. |
| `work_models_weekly_minutes_range` | `check (weekly_minutes between 1 and 10080)` | 10080 minutes is a full week. |
| `work_models_weekdays_valid` | `check (array_ndims(working_weekdays) = 1 and cardinality(working_weekdays) between 1 and 7 and working_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[])` | Only ISO weekday numbers, between one and seven of them. |

A check cannot reject duplicates, because it cannot use a subquery. The Zod schema rejects them, and the target function counts distinct days.

Work models come from the seed only, there is no API (O-15).

### work_days

| column | type |
| --- | --- |
| id | uuid, primary key |
| user_id | uuid, foreign key to `users` |
| clocked_in_at | timestamptz |
| clocked_out_at | timestamptz, **null** |

| Constraint or index | Definition | Why |
| --- | --- | --- |
| `work_days_one_open_per_user` | partial unique index `(user_id) where clocked_out_at is null` | At most one open work day per user (R-4.1.4, R-4.1.5). |
| `work_days_no_overlap` | `exclude using gist (user_id with =, tstzrange(clocked_in_at, clocked_out_at) with &&)` | Work days of a user never overlap (O-18). A NULL end is an open range up to infinity, so an open work day also blocks anything after it, and two open work days always overlap. On a second clock-in either this or the partial index may fire. Both map to 409. |
| `work_days_out_after_in` | `check (clocked_out_at is null or clocked_out_at > clocked_in_at)` | A work day has a positive length. |
| `work_days_whole_minutes` | `check (extract(epoch from clocked_in_at) % 60 = 0 and (clocked_out_at is null or extract(epoch from clocked_out_at) % 60 = 0))` | O-6 in the database. Epoch does not depend on the time zone. |
| `work_days_id_user_unique` | unique `(id, user_id)` | The target of the composite foreign keys from `breaks` and `time_entries`. |
| `work_days_user_clocked_in` | index `(user_id, clocked_in_at)` | Weeks and months are loaded with `clocked_in_at >= start and < end`. The bounds come from `shared/time`. |

### breaks

| column | type |
| --- | --- |
| id | uuid, primary key |
| user_id | uuid, foreign key to `users` |
| work_day_id | uuid |
| started_at | timestamptz |
| ended_at | timestamptz, **null** |

| Constraint or index | Definition | Why |
| --- | --- | --- |
| `breaks_work_day_fk` | foreign key `(work_day_id, user_id)` to `work_days (id, user_id)` | `user_id` is copied onto the break so the per-user constraints can live on this table. This key guarantees it is the work day's user. |
| `breaks_one_running_per_user` | partial unique index `(user_id) where ended_at is null` | One running break per user. |
| `breaks_no_overlap` | `exclude using gist (user_id with =, tstzrange(started_at, ended_at) with &&)` | Breaks of a user never overlap. |
| `breaks_end_after_start` | `check (ended_at is null or ended_at > started_at)` | A break has a positive length. |
| `breaks_whole_minutes` | `check (extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0))` | O-6. |
| `breaks_work_day` | index `(work_day_id)` | Breaks are loaded by work day. |

A break lying inside its work day spans two tables, so the service checks it under the owner lock.

### time_entries

| column | type |
| --- | --- |
| id | uuid, primary key |
| user_id | uuid, foreign key to `users` |
| work_day_id | uuid |
| project_id | uuid, **null**, foreign key to `projects` |
| category | text, **null** |
| started_at | timestamptz |
| ended_at | timestamptz, **null** |

| Constraint or index | Definition | Why |
| --- | --- | --- |
| `time_entries_work_day_fk` | foreign key `(work_day_id, user_id)` to `work_days (id, user_id)` | Same reason as for breaks. |
| `time_entries_category_valid` | `check (category in ('general', 'meeting'))` | A check passes on NULL, so a project entry with no category is fine. |
| `time_entries_project_or_category` | `check (num_nonnulls(project_id, category) = 1)` | An entry has a project or a category, not both and not neither. "General" and "Meeting" are the task's two categories, not projects. |
| `time_entries_one_running_per_user` | partial unique index `(user_id) where ended_at is null` | One running timer per user (R-4.2.5). |
| `time_entries_no_overlap` | `exclude using gist (user_id with =, tstzrange(started_at, ended_at) with &&)` | Entries of a user never overlap (R-4.4.6). |
| `time_entries_end_after_start` | `check (ended_at is null or ended_at > started_at)` | R-4.4.5. |
| `time_entries_whole_minutes` | `check (extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0))` | O-6. |
| `time_entries_work_day` | index `(work_day_id)` | Entries are loaded by work day. |

An entry may overlap a break (O-19). The break is subtracted from its net time. An entry lying inside its work day is a service check.

### timesheets

One row per user and ISO week, created at the first submit. **No row means open.** Nothing is written on GET.

| column | type |
| --- | --- |
| id | uuid, primary key |
| user_id | uuid, foreign key to `users` |
| iso_year | smallint |
| iso_week | smallint |
| status | text |
| submitted_at | timestamptz, **null** |
| decided_by | uuid, **null**, foreign key to `users` |
| decided_at | timestamptz, **null** |
| rejection_comment | text, **null** |
| target_minutes | integer, **null** |
| actual_minutes | integer, **null** |

| Constraint | Definition | Why |
| --- | --- | --- |
| `timesheets_one_per_user_week` | unique `(user_id, iso_year, iso_week)` | One timesheet per employee and ISO week (R-4.5.1). |
| `timesheets_iso_week_range` | `check (iso_week between 1 and 53)` | Whether week 53 exists in that year is checked in `shared/time`. |
| `timesheets_status_valid` | `check (status in ('open', 'submitted', 'approved', 'rejected'))` | A fixed list of statuses. |
| `timesheets_fields_match_status` | see below | Which columns are filled in which status, in one place. |
| `timesheets_not_own_decision` | `check (decided_by is null or decided_by <> user_id)` | Nobody approves or rejects their own week (R-4.7.5). |

`timesheets_fields_match_status` reads like a table of which columns are filled in which status. Every "filled" condition says `is not null`, because a NULL inside an OR would make the whole check pass.

```sql
check (
     (status = 'open'
        and submitted_at is null and decided_by is null and decided_at is null
        and target_minutes is null and actual_minutes is null)
  or (status = 'submitted'
        and submitted_at is not null and decided_by is null and decided_at is null
        and target_minutes is null and actual_minutes is null and rejection_comment is null)
  or (status = 'approved'
        and submitted_at is not null and decided_by is not null and decided_at is not null
        and target_minutes is not null and target_minutes >= 0
        and actual_minutes is not null and actual_minutes >= 0
        and rejection_comment is null)
  or (status = 'rejected'
        and submitted_at is not null and decided_by is not null and decided_at is not null
        and target_minutes is null and actual_minutes is null
        and rejection_comment is not null and length(trim(rejection_comment)) > 0)
)
```

An open week may keep the last rejection comment, so the employee sees what to fix. The next submit clears it (O-28).

Transitions are compare-and-set: `update ... where id = $1 and status = 'submitted'`. Zero rows updated means 409. An admin reopen (approved to open) and an owner reopen (rejected to open) clear `submitted_at`, `decided_by`, `decided_at` and the totals. The history is in the audit log.

### overtime_corrections

| column | type |
| --- | --- |
| id | uuid, primary key |
| user_id | uuid, foreign key to `users` |
| minutes | integer |
| reason | text |
| booked_by | uuid, foreign key to `users` |
| booked_at | timestamptz |

| Constraint or index | Definition | Why |
| --- | --- | --- |
| `overtime_corrections_not_zero` | `check (minutes <> 0)` | A correction of zero changes nothing. |
| `overtime_corrections_reason_present` | `check (length(trim(reason)) > 0)` | R-4.6.5. The column is NOT NULL, so there is no NULL trap. |
| `overtime_corrections_not_own` | `check (booked_by <> user_id)` | Nobody books a correction on their own account. |
| `overtime_corrections_user` | index `(user_id)` | The balance and its history are loaded by user. |

The target must be an employee or a manager, because admins have no overtime account. The service checks that.

### audit_log

| column | type |
| --- | --- |
| id | bigint, generated always as identity, primary key (Drizzle `mode: "number"`) |
| occurred_at | timestamptz |
| actor_id | uuid, foreign key to `users` |
| action | text |
| entity_id | uuid |
| subject_user_id | uuid, foreign key to `users` |
| iso_year | smallint, **null** |
| iso_week | smallint, **null** |
| old_value | jsonb, **null** |
| new_value | jsonb, **null** |
| reason | text, **null** |

`id` is a growing number, so "in the order it happened" is `order by id`. That also holds for several rows written in one transaction with the same `occurred_at`.

| Constraint, trigger or index | Definition | Why |
| --- | --- | --- |
| `audit_log_action_valid` | `check (action in (...))`, the names below | A fixed list. The prefix says which table `entity_id` points to, so there is no separate `entity_type` that could contradict it. |
| `audit_log_reason_required` | `check (action not in (the nine created, updated and deleted actions, 'timesheet.rejected', 'timesheet.reopened', 'overtime.corrected') or (reason is not null and length(trim(reason)) > 0))` | Manual changes, rejections, admin reopens and corrections always carry a reason (R-4.4.9, R-4.8.11). The explicit `is not null` matters: `length(trim(NULL)) > 0` is NULL, and NULL passes a check. |
| `audit_log_week_pair` | `check ((iso_year is null) = (iso_week is null))` | The week is NULL only for overtime corrections. For everything else it is the week of the work day or the timesheet, so the manager's week view lists its manual changes (O-4) with one indexed query. |
| `audit_log_append_only` | trigger `before update or delete`, raises | A second layer. The main guarantee is that no route or service updates or deletes audit rows (R-4.8.12, R-4.8.13). Tests clean up with `truncate`, which row triggers do not see. |
| `audit_log_subject_week` | index `(subject_user_id, iso_year, iso_week)` | The week view and the history of a user. |
| `audit_log_entity` | index `(entity_id)` | The history of one record. |

Action names:

- `work_day.clocked_in`, `work_day.clocked_out`, `work_day.created`, `work_day.updated`, `work_day.deleted`, `work_day.discarded`
- `break.started`, `break.ended`, `break.created`, `break.updated`, `break.deleted`, `break.discarded`
- `time_entry.started`, `time_entry.stopped`, `time_entry.created`, `time_entry.updated`, `time_entry.deleted`, `time_entry.discarded`
- `timesheet.submitted`, `timesheet.approved`, `timesheet.rejected`, `timesheet.reopened` (admin), `timesheet.reopened_by_owner`
- `overtime.corrected`

`*.discarded`: a timer, break or work day that ends in the minute it started is deleted (O-6) and logged with this action. It needs no reason, because the user did not choose to delete it.

There is no foreign key to the entity. Deleting an entry must not touch its history.

### Sessions

Dev login sets a signed, httpOnly cookie with the user id (`@fastify/cookie`, `SESSION_SECRET`). There is no table.

## Core idea

Everything recorded hangs off a work day (one clock-in to one clock-out). Breaks and entries point to their work day. A work day belongs to the Berlin date of its clock-in, and that date decides the ISO week, for the work day and for everything in it (O-24). Breaks and entries are always loaded by `work_day_id`, never by their own times.

Net time of a day = the sum over the work days starting on that date of (clock-out - clock-in - breaks). Project totals = the entries' net time (an entry minus the breaks inside it). What is left of the net time is "Unassigned". These are computed, not stored.

## Concurrency

- Every transaction that changes a user's time data starts with `select id from users where id = $owner for no key update`, through one helper `lockOwner(tx, ownerId)`. Exactly one user row is locked per transaction: the owner of the data.
- Why `for no key update` and not `for update`: every insert that references a user (an entry's `user_id`, `decided_by`, the audit `actor_id`) takes a light `for key share` lock on that user row. `for update` blocks those inserts. A manager approving a week would then wait for the manager's own clock-in, and a write before the lock could deadlock. `for no key update` still queues all changes of one owner, but lets foreign-key inserts through.
- The lock protects the rules that span tables: "a running timer needs an open work day", "inside its work day", "week not locked", "approval totals match the data". The single-table rules hold even without the lock (partial unique indexes, exclusions, checks).
- The error mapping turns `40P01` (deadlock) and `40001` (serialization failure) into 409, so a rare race gives "try again" and not 500.
- Reads that need several queries to agree (week view, team detail, CSV export) run in `db.transaction(fn, { isolationLevel: "repeatable read", accessMode: "read only" })`. They see one snapshot, so a reopen in the middle of an export cannot mix two states.
- Tests: two parallel clock-in requests give one 201 and one 409 (API level). Two separate connections that insert open work days directly, without the lock, give exactly one success (database level, pool of at least 2).

## Flows

| Flow | Service checks (under the owner lock) | Database guarantee |
| --- | --- | --- |
| clock in | not an admin (403); no open work day; the week of the clock-in date is open | `work_days_one_open_per_user`, `work_days_no_overlap` |
| clock out | open work day; stop the running entry and break at the same instant; zero-length rows are deleted, children first, then logged as `discarded` | checks |
| start timer | open work day; its week is open; project membership (404) or a category; ends a running break; stops the running entry first (update before insert) | `time_entries_one_running_per_user`, `time_entries_no_overlap`, `time_entries_project_or_category` |
| start or end break | open work day; its week is open; starting stops the running entry | `breaks_one_running_per_user`, `breaks_no_overlap` |
| manual add, edit, delete (owner) | only closed records (a running one is stopped, not edited); the week is open; the change stays in the same week (`WEEK_CHANGE_NOT_ALLOWED`); entries and breaks stay inside their work day, and a work day edit keeps its children inside (`OUTSIDE_WORK_DAY`); a work day with breaks or entries cannot be deleted (`WORK_DAY_NOT_EMPTY`); not in the future; a reason | exclusions, checks, composite foreign keys, `audit_log_reason_required` |
| submit | not an admin (403); owner; the week has started (`WEEK_IN_FUTURE`, 400); status open; no open work day in it; select the row, then insert or update | `timesheets_fields_match_status`, `timesheets_one_per_user_week` |
| approve or reject | 403 for one's own week (the owner id is in the URL); manager of the owner or admin, else 404; status submitted; approve computes and saves the totals | `timesheets_fields_match_status`, `timesheets_not_own_decision` |
| reopen (admin), reopen after rejection (owner) | status approved or rejected; a reason for the admin | `timesheets_fields_match_status`, `audit_log_reason_required` |
| overtime correction (admin) | target is an employee or a manager; reason | `overtime_corrections_*` |

Every lock check uses the week of the work day the change belongs to, not the week of "now". At 01:00 on Monday, inside a night shift that started on Sunday, the timer belongs to Sunday's week.

Routes that act on a week carry the owner: `/timesheets/:userId/:isoYear/:isoWeek/approve`. That lets the API return 403 for one's own week before it loads anything.

## Derived values

Pure functions in `packages/shared`:

- day and week boundaries as UTC instants, the ISO week of a date, whether week 53 exists
- net time of a work day and of an entry, project totals and Unassigned stretches
- target minutes per day and per week from work models (latest `valid_from` on or before the day, distinct weekdays, remainder to the first days, 0 before the first model)
- overtime balance = sum(actual - target) over approved timesheets + sum(corrections)

## Drizzle

- The schema builder can express `check()`, `uniqueIndex().where()`, `unique()`, composite `foreignKey()` with `onDelete`, `primaryKey()`, `smallint().array()`, identity columns, `.for("no key update")` and transaction isolation levels.
- A custom SQL migration (`pnpm db:generate --custom`) is needed for the three exclusion constraints and the audit trigger. drizzle-kit does not know about them, so a later change to a column they use is written by hand.
- Raw SQL inside `check()` and `.where()` uses the SQL column names (`clocked_out_at`), not the TypeScript ones.
- Every generated SQL file is read before it is committed.

## Migrations plan

Each migration comes with the feature that needs it.

| Migration | Content |
| --- | --- |
| `0000` | `btree_gist` (exists) |
| `0001` | users, projects, project_members, work_models |
| `0002` | work_days, breaks, time_entries |
| `0003` | custom: the exclusion constraints |
| `0004` | timesheets, overtime_corrections |
| `0005` | audit_log |
| `0006` | custom: the append-only trigger |
