# Time Tracking Module

Time tracking for a construction company of about 40 people. Employees clock in and out, run project timers and take breaks on their phones. Managers approve weekly timesheets. Admins reopen weeks, book overtime corrections and export approved hours as CSV.

The business rules live in `docs/business-rules.md`, each with an ID. Code review and test names refer to those IDs. When a rule leaves something open, use the working decision in its "Open points" table and record final decisions in the README under "Decisions".

## Stack

Mandatory, do not add other frameworks:

- TypeScript in strict mode everywhere
- pnpm workspace: `apps/api`, `apps/web`, `packages/shared`
- API: Fastify. Database: PostgreSQL with Drizzle ORM and Drizzle migrations, started with Docker Compose
- Web: React + Vite
- Validation: Zod schemas in `packages/shared`, used by both the API and the web app
- Tests: Vitest

Small helper libraries are allowed. Every one of them gets a line in the README saying why it is needed.

## Commands

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait   # PostgreSQL on localhost:5433, waits until healthy
pnpm db:migrate               # dev database; tests migrate the test database themselves
pnpm dev                      # API on :3000, web on :5173 (proxies /api)
pnpm check                    # lint + type check + tests, must pass before every commit
```

## Rules that are never broken

- Timestamps are stored in UTC. Day and week boundaries follow `Europe/Berlin`. Durations are shown as `H:MM`. See the `time-and-timezones` skill.
- Invariants live in the database: unique and partial indexes, check and exclusion constraints, foreign keys.
- Every endpoint checks authorization in the API. Someone else's data returns 404. 403 only for actions the role can never do (see the `api` rule).
- Every change to an entry and every timesheet or overtime action writes an audit record in the same transaction.
- No `any`, no `@ts-ignore`, no `eslint-disable`, no non-null assertions.
- Never edit a migration that is already committed. Generate a new one.
- No secrets in the repository. New settings go to `.env.example`.
- Code explains itself through names. Comments only for a non-obvious "why".

## How work is done

- One small, reviewable change at a time, each with its tests.
- Every feature is reviewed by the `code-reviewer` agent before it lands on `main`.
- For business rules and authorization, the `test-writer` writes the tests first from `docs/business-rules.md`. The `implementer` makes them pass, and both land in one commit. Other tests are written by the implementer.
- Agents never commit, push or merge. The developer approves every commit, push and merge one by one.
- Commits follow the `commits` skill.

## Rules, skills and agents

Path-scoped rules in `.claude/rules/` load by themselves when matching files are touched: `typescript.md`, `api.md`, `database.md`, `web.md`, `tests.md`.

| Skill | Use it when |
| --- | --- |
| `time-and-timezones` | anything with dates, days, weeks, durations or the clock |
| `feature-slice` | adding or changing a rule, a field or a feature end to end |
| `testing` | writing or reviewing tests |
| `ui-design` | screens, components, styles, copy in the web app |
| `commits` | writing a commit message or splitting work into commits |
| `writing-style` | README, docs, commit bodies, any prose |

| Agent | Job |
| --- | --- |
| `implementer` | one scoped change with its tests |
| `test-writer` | tests from `docs/business-rules.md`, without reading the implementation |
| `code-reviewer` | read-only review of every change before it lands on `main` |
| `docs-writer` | README and docs in sync with the code |
