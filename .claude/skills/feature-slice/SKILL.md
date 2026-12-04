---
name: feature-slice
description: Step-by-step procedure for adding or changing a business rule or a field end to end, from requirement through database, shared schema, API, tests and screen. Use when implementing a feature, a new rule or a new field.
---

# Adding a feature, rule or field

Work through the layers in this order. Skip a layer only when the change really does not touch it.

## 1. Requirement

- Find the requirement ID in `docs/business-rules.md`. If the rule is new, add a row with a new ID first.
- Write down in one sentence what must be true when you are done.

## 2. Database (if the data changes)

- Change the Drizzle schema in `apps/api/src/db/schema.ts`.
- If the rule is an invariant (unique, no overlap, value range, reference), express it as a constraint with an explicit name.
- `pnpm db:generate`, then read the generated SQL. For things drizzle-kit cannot express, `pnpm db:generate --custom` and write the SQL by hand.
- Never edit a migration that is already committed. Add a new one.
- `pnpm db:migrate` locally and against the test database.

## 3. Shared (schemas and calculations)

- Add or change the Zod schema in `packages/shared/src/schemas`. API and web both import it.
- If there is a calculation, write it as a pure function in `packages/shared` with unit tests next to it.

## 4. API

- Service function in `apps/api/src/modules/<feature>/service.ts`: checks the business rule, runs in a transaction, writes the audit record in the same transaction.
- Route in `routes.ts`: shared schemas, session required, authorization policy before any data access.
- New expected failures get an error code in `errors.ts` with their HTTP status.
- API tests: the main case, the rule being broken, and access by someone who must not have it (404 or 403, see the `api` rule).

## 5. Web

- Client function in `apps/web/src/api` that parses the response with the shared schema.
- Update the screen. Show the API error message when the server refuses.
- Keep the loading, empty and error states working.

## 6. Finish

- `pnpm check` passes.
- List the rule IDs you covered in your report. The Status and Tests columns are filled in by the `docs-writer`.
- If you made a decision the task does not cover, add it to the README under "Decisions".
- Split into commits following the `commits` skill.
