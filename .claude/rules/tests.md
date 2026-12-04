---
paths: ["**/*.test.ts", "**/*.test.tsx", "**/test/**"]
---

# Tests (Vitest)

Read the `testing` skill when writing new tests.

- Test names describe behaviour in plain English and start with the requirement ID: `it("R-4.1.3 returns 409 on a second clock-in")`.
- A test that would still pass with the bug in place is not a test. Check that it fails without the code it covers.
- Never weaken, skip or delete a test to make the suite pass. If a test is wrong, say why in the commit message.
- No `it.only`, no `it.skip` on `main`.
- Unit tests use a fixed `now`. API tests use a fixed clock injected into the app.
- API tests run against a real PostgreSQL test database. The database constraints are part of what is being tested, so they are never mocked.
