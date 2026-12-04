---
name: testing
description: How tests are chosen, organised and written in this repo with Vitest - which tests are worth having, budgets per area, unit tests for calculations, API tests against a real PostgreSQL database, authorization tables and the concurrency tests. Use when writing, reviewing, trimming or fixing tests.
---

# Testing

Every test is read and explained in a review call. A test is worth having when it catches a bug that no other test catches, and when it keeps passing while the code is refactored without changing behaviour. Fewer, sharper tests beat many similar ones.

## Keep a test only if

1. It names one rule or one decision branch (an ID from `docs/business-rules.md`, or a constraint name). If you cannot say which rule it protects, it does not belong.
2. It fails when that rule breaks. Flip the condition or remove the check, run it, see red.
3. No other test fails for the same broken line. If two tests always fail together, keep the clearer one.
4. It checks what a user or a caller can observe: a return value, a status code and body, a row in the database, an audit record. Not which function was called or how the SQL is built.
5. Its expected values are written out by hand (`480`, `"8:00"`, `409`), not computed with the same logic as the code.

## Where effort goes

Spend tests where a mistake is likely and costly. Spend few where the framework already guarantees the behaviour.

| Worth a test | Not worth a test |
| --- | --- |
| Day and week boundaries in `Europe/Berlin`, the 23 and 25 hour days, ISO week 53, a work model change mid-week | that Temporal or `Intl` work |
| Every decision branch of a calculation: net time, Unassigned, targets, overtime | the same branch again with other numbers |
| A constraint that carries a business rule: one open work day, no overlap, status fields match, reason required, append-only audit | that Zod rejects a missing field, once per field or once per route |
| A status transition and its 409 | that Drizzle maps a column, that a foreign key exists for every reference |
| Each distinct authorization outcome of a route (404, 403) and that nothing changed | the full authorization matrix again on every route |
| Two requests at the same time | a sleep-based "race" that passes by luck |
| The audit record written in the same transaction | the exact JSON layout of every audit record |

## Budgets

Rough limits per area. Going over is fine with a reason, not by habit.

| Area | Budget |
| --- | --- |
| A pure calculation (one exported function) | 3 to 8: each branch once, plus the reference cases from the `time-and-timezones` skill that touch it |
| Policies | one table per policy, one row per role and relationship |
| Database constraints | one rejected case per constraint that carries a rule, plus one valid row per table. Foreign keys only where deleting is a business decision (O-26) |
| One API route | the success path, each error code the route can return once, each distinct authorization outcome once |
| One feature area (time recording, manual changes, weeks) | 30 to 45 |

## Levels

Test each rule at the cheapest level that can show it. Test it a second time at another level only when that level proves something new.

- Calculations live in `packages/shared` and are tested there. API tests check the wiring with one case per screen (the week view shows the totals, the target and the difference) and do not repeat the DST cases.
- Constraints are tested in `apps/api/test/db`. The API test for the same rule checks the error code the user gets, not the constraint again.
- The full authorization matrix is tested in `policies.test.ts`. A route test only proves that the route asks the right policy with the right owner.

## Where tests live

| Kind | Location | What it covers |
| --- | --- | --- |
| Unit | next to the code, `packages/shared/src/**/*.test.ts`, `apps/api/src/**/*.test.ts` | pure calculations, policies, config, error mapping |
| Database | `apps/api/test/db/*.test.ts`, one file per migration plus `lock-owner.test.ts` | constraints, indexes, the audit trigger, `lockOwner` |
| API | `apps/api/test/**/*.test.ts` | routes through `app.inject()`: status, body, database state, audit records |
| End-to-end (optional) | `apps/web/e2e` | the main flow in a browser with Playwright |

## Unit tests

- Pure input and output, no mocks. The functions do not touch the clock or the database; "now" is a parameter.
- Write local times as Berlin times (`berlin("2026-10-25T06:00")`), so the reader sees the business case, not UTC arithmetic.
- `berlin()` rejects a local time that does not exist or exists twice. Write those as UTC instants (`utc("2026-10-25T00:30Z")`) and say in the name which of the two 02:30s it is.

## Database and API tests

- They run against a real PostgreSQL test database whose name ends in `_test`. The `api` global setup runs the migrations. Pass another one with `TEST_DATABASE_URL=postgres://...:5433/<name>_test`, for example when two worktrees run tests at once, because the tests empty the tables.
- Vitest runs the `api` project with `fileParallelism: false`, so test files never see each other's data. `pnpm check` needs `docker compose up -d --wait`.
- Never mock the database. The constraints are part of what is tested.

Helpers in `apps/api/test/support`:

| Helper | Use |
| --- | --- |
| `createTestApp()` | builds the app with the test database and a `TestClock`. Returns `{ app, db, clock }`. Close it in `afterAll` with `app.close()` |
| `resetApiTest({ db, clock })` | in `beforeEach`: empties every table and sets the clock back to `2026-12-02T08:00:00Z` (a Wednesday) |
| `resetDatabase(db)` | in `beforeEach` of a database test without an app |
| `login(app, userId)` | returns the session cookie for `inject({ headers: { cookie } })` |
| `clock.set("2026-12-07T06:00:00Z")`, `clock.advanceMinutes(30)` | move "now" |
| `createTeam(db)` | Ola (admin), Maria and Tomasz (managers), Anna (Maria's employee), Piotr (Tomasz's employee) |
| `createUser`, `createProject(db, { name, memberIds })`, `createWorkModel`, `createWorkDay` | one row each, only what the test needs |
| `utc("...Z")`, `expectViolation(query, "constraint_name")`, `countConnectionsWaitingForALock(db)` | instants for inserts, constraint checks, waiting for a lock without sleeping |

- Build the data the test needs in the test, with these helpers. No seed script, no shared fixtures with more rows than the test reads.
- For a change, assert three things: the status code, the response body, and the database afterwards, including the audit record.
- For a denied request, assert the status and that the data did not change.

## Authorization tests

The policies get the full matrix as a table, so every combination is visible in one place:

```ts
it.each([
  { id: "R-4.7.2", actor: "employee", target: "another employee", expected: "not_found" },
  { id: "R-4.7.3", actor: "manager", target: "an employee of another team", expected: "not_found" },
  { id: "R-4.7.4", actor: "admin", target: "any employee", expected: "allow" },
])("$id $actor reading $target: $expected", ({ actor, target, expected }) => { ... });
```

A route test then covers each distinct outcome once: someone else's data gives 404, a forbidden action gives 403, and the data is unchanged. Do not repeat every row of the matrix per route.

## Concurrency tests

Two tests, and each one proves something different.

```ts
const [first, second] = await Promise.all([clockIn(cookie), clockIn(cookie)]);
expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409]);
expect(await countOpenWorkDays(anna.id)).toBe(1);
```

The API test needs a pool of at least two connections, otherwise the requests run one after another and the test proves nothing. The database test inserts two open work days for the same user on two connections without the lock and expects the unique index to reject one: the database is the guarantee. Wait for the second connection with `countConnectionsWaitingForALock`, never with a sleep.

## Writing a test

- Arrange, act, assert, in that order. One action per test.
- No `if`, loops or calculations in a test. A table with `it.each` is fine when the table is the point.
- Data reads like the business: Anna clocks in at 07:00 Berlin time on Monday 7 December, not `user1` at an epoch number.
- Name: `describe` per feature, `it` per behaviour, starting with the requirement ID, as a sentence: `"R-4.4.4 rejects a change to an entry in a submitted week"`.
- Do not edit the Status and Tests columns in `docs/business-rules.md`. The `docs-writer` fills them in before submission.

## Red flags

- Ten tests with the same shape and different numbers.
- A test that would pass with the rule removed.
- Asserting on a mock, a spy or the order of internal calls.
- A test that sleeps.
- Checking a value the test computed with the code under test.
- One test checking five rules, so its failure does not say which one broke.

## Before you finish

- Break the rule on purpose (remove the check, flip the condition) and see the new test turn red. Then restore it.
- Count your tests against the budget above, and say in your report if you went over and why.
- `pnpm check` passes.
