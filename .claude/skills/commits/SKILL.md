---
name: commits
description: Conventional Commits format and how to split work into small commits that tell a story. Use when writing a commit message, preparing a commit, or deciding what goes into one commit.
---

# Commits

The reviewers read the history to follow how the project was built. Many small commits, each one understandable on its own.

## Format

```
<type>(<scope>): <summary>

<body, optional: why the change was needed, wrapped at 72 characters>
```

- Types: `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `perf`, `style`.
- Scopes: `api`, `web`, `shared`, `db`, `docs`, `repo`. Leave the scope out when a commit really spans the whole repo.
- Summary: English, imperative, lower case, no full stop, at most 72 characters. "add clock-in endpoint", not "Added clock-in endpoint."
- Body: only when the reason is not obvious from the summary. Say why, not what.
- No trailers.

## Examples

```
feat(db): add work days with one open day per user
feat(shared): calculate net working time of a day
test(shared): cover the 25-hour day at the end of daylight saving
feat(api): clock in and clock out
fix(api): return 409 instead of 500 on a concurrent clock-in
docs: explain 404 for other users' data
```

## One commit

- One logical change. If the summary needs "and", it is probably two commits.
- The code and its tests go in the same commit.
- `pnpm check` passes on every commit.
- A migration goes in the same commit as the schema change that produced it.
- No unrelated formatting changes mixed in.

## Order that reads well

For a feature: schema and migration, then shared schemas and calculations with unit tests, then the API with API tests, then the screen, then docs.
