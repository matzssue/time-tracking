---
paths: ["apps/web/**"]
---

# Web app (React + Vite)

Before building or changing a screen, read the `ui-design` skill.

## Layout

```
apps/web/src/
  main.tsx, app.tsx      entry, router, providers
  api/                   typed fetch client, one function per endpoint, parses responses with shared Zod schemas
  screens/<screen>/      my-day, my-week, team, admin: the screen and its parts
  components/            shared UI parts (button, table, status badge, duration)
  styles/                _tokens.scss (colours, spacing, type), _breakpoints.scss, global.scss
```

## Styles (SCSS)

- Every component has its own `.scss` file next to it, imported by the component.
- Class names follow BEM with the component name as the block: `.timer-card`, `.timer-card__value`, `.timer-card--running`. That keeps names unique without CSS Modules.
- Colours, spacing and type sizes are CSS variables from `_tokens.scss`. Do not hard-code values.
- SCSS is used for `@use`, nesting at most one level deep, and the breakpoint mixin from `_breakpoints.scss`. Media queries cannot read CSS variables, so breakpoints are the only SCSS variables.
- `@use`, never `@import`. No `@extend`.

## Rules

- Function components and hooks only. One component per file, named like the file.
- Server state lives on the server. Fetch it, show it, refetch after a change. Do not copy it into local state.
- The running timer shows `now - startedAt` where `startedAt` comes from the API. After a reload the timer is still right, because the browser never owns the start time.
- Every screen handles three states besides success: loading, empty, error. The error state says what failed and offers a retry.
- Forms validate with the same Zod schema as the API, and still show the API error when the server says no.
- Durations go through one `formatDuration` helper from `packages/shared`: `8:57 h`, never `8.95`.
- Dates and times are shown in `Europe/Berlin`, not in the browser's time zone.
- Hiding a button is a convenience, not security. The API decides.
- The interface is in English.
