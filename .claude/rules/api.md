---
paths: ["apps/api/**"]
---

# API (Fastify)

## Layout

```
apps/api/src/
  app.ts                 builds the Fastify instance, registers plugins, modules and the error handler
  server.ts              starts it
  config.ts              reads and validates env with Zod
  db/                    Drizzle schema, client, seed
  auth/                  dev login, session cookie, current user
  authorization/         pure policy functions: who may see or do what
  modules/<feature>/     routes.ts + service.ts (+ queries.ts when the SQL gets long)
  errors.ts              DomainError, error codes, their HTTP status, the error handler
```

- `routes.ts` does HTTP only: schemas, the current user from the session, call the service, send the result.
- `service.ts` owns the flow: open the transaction, lock, load the target, call the policy, apply the rule, write the audit record.
- No repository layer on top of Drizzle. The service talks to Drizzle directly.

## Shared schemas are the wire format

- Schemas in `packages/shared` describe the JSON that goes over HTTP. Instants are ISO strings (`z.iso.datetime()`), local dates are `z.iso.date()`. Convert to Temporal inside the service, never in the schema.
- Zod 4 with a matching version of `fastify-type-provider-zod`. Fastify validates, handlers never parse by hand.

## Status codes

| Status | When |
| --- | --- |
| 400 | the request is wrong on its own: it does not match the schema, an end is before its start, an entry is in the future |
| 401 | no session |
| 404 | the record does not exist, or it belongs to someone the user may not see, or it is a project the employee is not a member of. These look the same, so the API does not reveal what exists |
| 403 | the role can never do this action: a manager approving or rejecting their own week, a non-admin calling an admin action (reopen, overtime corrections, export, full audit log), an admin recording time or submitting a week. The role is checked before any record is loaded, so a 403 never reveals that a record exists |
| 409 | conflict with stored data: second clock-in, timer without an open work day, overlap, any change in a week that is not open (`WEEK_LOCKED`), invalid status transition |

Errors have one shape: `{ "error": { "code": "WEEK_LOCKED", "message": "..." } }`. Codes are `SCREAMING_SNAKE_CASE`.

## Errors

- Expected business failures throw `new DomainError("WEEK_LOCKED")`. The code decides the status.
- One `setErrorHandler` in `errors.ts` maps everything:
  - `DomainError` to its status;
  - Fastify validation errors to 400 with `VALIDATION_FAILED` and the issues;
  - PostgreSQL constraint errors: Drizzle wraps driver errors, so the PostgreSQL code and constraint name are on `error.cause`. First the constraint name is looked up in the map in `errors.ts` (add every constraint that needs its own error code there). Without a match, the SQLSTATE decides: `23505` unique, `23P01` exclusion, `23503` foreign key and `23001` restricted delete, `40P01` deadlock and `40001` serialization failure to 409, `23514` check to 400;
  - other Fastify client errors keep their own 4xx status (413, 415, ...) in the same error shape;
  - anything else to 500 without internal details, and it is logged.
- Never catch a database error inside a transaction and carry on. After a failed statement PostgreSQL aborts the whole transaction. Let it propagate to the error handler.

## Authorization

- Roles: `employee`, `manager`, `admin`. Policy functions are pure: they take the acting user and the target owner (with the owner's manager) and return allow or deny. They are unit tested.
- To check access to one record, the service loads it inside the transaction, then asks the policy. Denied means 404 (or 403, see the table).
- Lists are filtered in the query by the user ids the actor may see. Never load everything and filter afterwards.
- Only the owner changes time data. Employees (and managers, for their own time) clock in and out, run timers and take breaks, and in an open week add, change and delete their own work days, breaks and entries. Every manual change needs a reason and writes an audit record with the old and the new value.
- The owner submits their week and moves a rejected week back to open.
- Week actions carry the owner in the route: `/timesheets/:userId/:isoYear/:isoWeek/approve`. Approving or rejecting one's own week is then a 403 before anything is loaded.
- A manager reads the data of their team, including the history of their entries, and approves or rejects their team's submitted weeks. A manager never changes anyone else's time data and never approves or rejects their own week.
- The admin reads everything, approves or rejects any submitted week, reopens approved weeks with a reason, books overtime corrections, exports and reads the full audit log. The admin does not record time or submit a week: those return 403 for an admin.
- "Who am I" comes from the session only, never from the body or the query.

## Transactions and concurrency

- Anything that changes data runs in one `db.transaction`. The audit record is written in the same transaction.
- Every transaction that changes a user's time data starts with `select id from users where id = $owner for no key update`, through one helper `lockOwner(tx, ownerId)`. Lock exactly one owner row per transaction: the owner of the data. That puts all changes of one user in a queue (clock-in, clock-out, timer, break, entries, submit, approve, reopen), so the checks inside the transaction see the current state.
- Why `no key update` and not `for update`: inserts that reference a user (an entry, `decided_by`, the audit `actor_id`) take `for key share` on that user row, and `for update` would block them.
- Every lock check (`WEEK_LOCKED` and the like) uses the week of the work day the change belongs to, not the week of now.
- Timesheet transitions are compare-and-set: `update ... where id = $1 and status = 'submitted'`. Zero rows updated means 409.
- Nothing is written on GET. A week with no timesheet row is open.
- Reads that need several queries to agree (week view, team detail, CSV export) run in a read-only repeatable read transaction: `db.transaction(fn, { isolationLevel: "repeatable read", accessMode: "read only" })`.
- The database constraints stay as the final guarantee. Two concurrency tests prove it. At API level, two parallel clock-ins give one 200 and one 409. At database level, two separate connections insert open work days without the lock and exactly one succeeds.
- Switching the timer: stop the running one (update) before inserting the new one, in the same transaction.

## Time

- Nothing calls `new Date()` directly. The app gets a `clock` (`now(): Temporal.Instant`) so tests can fix the time.
