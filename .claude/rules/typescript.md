---
paths: ["**/*.ts", "**/*.tsx"]
---

# TypeScript

The code is read line by line in a review call. Write it so that a reader understands each line without a comment.

## Types

- `strict` is on. No `any`, no `@ts-ignore`, no `@ts-expect-error`, no `eslint-disable`, no non-null assertion `!`.
- Data from outside (HTTP body, query, env, database JSON, `localStorage`) is `unknown` until a Zod schema parses it.
- Types that cross the API boundary come from Zod schemas in `packages/shared` via `z.infer`. Do not write the same shape twice.
- Use string literal unions and `as const` objects, not `enum`.
- Model states as discriminated unions, for example `{ status: "running"; startedAt } | { status: "stopped" }`, instead of optional fields that must be checked together.
- Return types are explicit on exported functions.

## Names

- Full words. `timesheet`, not `ts`. `durationMinutes`, not `dur`.
- Put the unit in the name when a number has one: `durationMinutes`, `targetMinutes`, `weeklyMinutes`. All durations in code are whole minutes.
- Functions are verbs (`calculateNetWorkTime`, `submitTimesheet`). Booleans read as questions (`isLocked`, `hasOpenWorkDay`).
- Files are `kebab-case.ts`. One concept per file.

## Structure

- Small functions with one job. Early returns instead of nested `if`.
- Business calculations are pure functions in `packages/shared`: data in, result out, no database, no clock, no I/O. The current time is passed in as a parameter.
- Named exports only, except where a tool requires a default export (for example `vite.config.ts`).
- No classes unless something has real state and behaviour together. No inheritance.
- No abstraction for a single use. Duplicate twice, extract on the third time.
- Expected business failures (week locked, no open work day) throw a `DomainError` with a code. One error handler maps codes to HTTP statuses. No result types, no try/catch around every call.

## Comments

- Default: none. Rename or extract a function instead.
- Allowed: a short "why" that the code cannot show, for example a link to the requirement ID or the reason for a lock.
- Never: comments that repeat the code, commented-out code, TODOs without an owner.

## Dates

- Never do date math with `Date` methods or local time. Use the helpers in `packages/shared/src/time`. Read the `time-and-timezones` skill.
