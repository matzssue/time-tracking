---
name: testing
description: How tests are organised and written in this repo with Vitest: unit tests for calculations, API tests against a real PostgreSQL database, authorization matrices and the concurrent clock-in test. Use when writing, reviewing or fixing tests.
---

# Testing

## Where tests live

| Kind | Location | What it covers |
| --- | --- | --- |
| Unit | `packages/shared/src/**/*.test.ts`, next to the code | pure calculations: net time, weekly totals, target hours, ISO weeks, formatting |
| API | `apps/api/test/**/*.test.ts` | routes through `app.inject()`, authorization, status codes, database state, constraints |
| End-to-end (optional) | `apps/web/e2e` | the main flow in a browser with Playwright |

## Unit tests

- Pure input and output. No mocks needed, because the functions do not touch the clock or the database.
- Use the reference cases from the `time-and-timezones` skill: spring forward, fall back, entry across midnight, ISO week across the year, work model change mid-week.
- Write times as local Berlin times in the test (`berlin("2026-10-25T06:00")`) so a reader sees the business case, not UTC arithmetic.
- `berlin()` rejects a local time that does not exist or exists twice. Write those cases as UTC instants (`utc("2026-10-25T00:30Z")`) and say in the test name which of the two 02:30s it is.

## API tests

- Run against a separate database, `time_tracking_test`, in the same Docker Compose service. `docker/postgres/init.sql` creates it when the container starts for the first time.
- Vitest has two projects: `unit` runs in parallel, `api` runs with `fileParallelism: false`, so API test files never see each other's data.
- The `api` global setup runs the migrations. Every test file starts from empty tables (`truncate ... cascade` in `beforeEach`). The append-only audit trigger fires on `update` and `delete`, not on `truncate`, so cleanup still works.
- `pnpm check` needs the database running (`docker compose up -d`). The README says so.
- Build data with small helpers (`createUser({ role: "manager" })`, `createWorkDay(user, ...)`), not with the seed script and not with large fixtures.
- Log in with `loginAs(user)`, which returns the session cookie for `inject`.
- The app is built with a fixed clock, so "now" is known in every test.
- Assert three things where they apply: the status code, the response body, and what is in the database afterwards.

## Authorization tests

Use a table so every combination is visible in one place:

```ts
it.each([
  { id: "R-4.7.2", actor: "employee", action: "reads another employee's week", expected: 404 },
  { id: "R-4.7.3", actor: "manager", action: "approves a week outside their team", expected: 404 },
  { id: "R-4.7.5", actor: "manager", action: "approves their own week", expected: 403 },
  { id: "R-4.7.4", actor: "admin", action: "reads any employee's week", expected: 200 },
])("$id $actor $action: $expected", async ({ actor, action, expected }) => { ... });
```

Every protected route gets at least one test that someone without access gets the right status (404 for someone else's data, 403 for a forbidden action, see the `api` rule), and that the data did not change.

## The concurrent clock-in test

```ts
const [first, second] = await Promise.all([clockIn(cookie), clockIn(cookie)]);
expect([first.statusCode, second.statusCode].sort()).toEqual([201, 409]);
expect(await countOpenWorkDays(user.id)).toBe(1);
```

The app's connection pool must allow at least two connections, otherwise the requests run one after another and the test proves nothing. Add a second test that inserts two open work days for the same user directly and expects the unique index to reject the second one. That test shows the database is the guarantee.

## Naming

- `describe` per feature, `it` per behaviour, starting with the requirement ID from `docs/business-rules.md`.
- Write the name as a sentence about behaviour: `"R-4.4.4 rejects a change to an entry in a submitted week"`.
- Do not edit the Status and Tests columns in `docs/business-rules.md`. The `docs-writer` fills them in before submission.

## Before you finish

- Make the code fail on purpose (comment out the rule, flip the condition) and check that the new test turns red. Then restore it.
- `pnpm check` passes.
