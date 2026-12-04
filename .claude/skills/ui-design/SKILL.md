---
name: ui-design
description: Design direction, tokens and screen checklist for the web app, made for workers on a construction site using a phone and for office staff on a desktop. Use before building or changing any screen, component, style or UI copy.
---

# UI design

## Who uses it and where

- Workers on a construction site: a phone, often outdoors in sunlight, sometimes with gloves, short moments of attention. They need one obvious next action and big, readable numbers.
- Managers and the office: a desktop, reading tables, approving weeks, exporting. They need dense, well aligned data.

The app should feel like a good tool: calm, clear and fast. Not a marketing page and not a template dashboard.

## Tokens

Defined once as CSS variables on `:root` in `apps/web/src/styles/_tokens.scss`. Component styles use only these. The single breakpoint (768 px) is a mixin in `_breakpoints.scss`.

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg` | `#f6f6f4` | page background |
| `--color-surface` | `#ffffff` | panels, tables |
| `--color-border` | `#deded8` | dividers, inputs |
| `--color-text` | `#1b1b19` | main text |
| `--color-text-muted` | `#5f5f5a` | secondary text, still at least 4.5:1 contrast |
| `--color-primary` | `#1f5f46` | primary buttons, running state |
| `--color-danger` | `#b42318` | destructive actions, errors, rejected |
| `--color-warning` | `#9a4a07` | submitted, waiting |
| `--color-success` | `#1f6f3a` | approved |
| `--space-1..7` | `4 8 12 16 24 32 48 px` | all spacing |
| `--radius` | `6px` | controls and panels |

- Font: the system stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`). Nothing to download on a slow site connection.
- Numbers use `font-variant-numeric: tabular-nums` so times line up.
- Type sizes: 14, 16, 20, 28, and 44 for the live timer.
- Light theme only. It reads better in sunlight.

## Layout

- Mobile first, tested at 360 px. Bottom navigation on the phone, a top bar from 768 px. Content max width 960 px.
- Touch targets at least 48 px high. The main action of a screen is a full-width button on the phone.
- Tables become lists of rows on the phone: label left, value right. Numbers are right-aligned.
- Navigation shows only the screens the role can use.

## Do not

- No gradients, glass effects, glows, neon or purple accents.
- No emoji and no decorative icons. Text labels first. A small icon only where it makes the label faster to read.
- No greeting heroes ("Welcome back!"), no exclamation marks, no filler copy.
- No cards inside cards, no shadow on every panel. Use borders and spacing.
- No placeholder text used as a label. No light grey text below 4.5:1 contrast.
- No spinner over the whole page when a skeleton of the real layout fits.
- No toast for an error the user has to act on. Show it next to the thing that failed.

## Copy

- English, short, verb first on buttons: "Clock in", "Start break", "Submit week", "Approve", "Reject".
- Status in words the user knows: "Not clocked in", "Working since 07:58", "On break since 12:01".
- Durations always `8:57 h`. Times in Berlin time, 24-hour clock.
- Errors say what happened and what to do: "This week is submitted and can't be changed. Ask your manager to reject it if something is wrong."

## Screen notes

- My week and Team show "Unassigned" as its own line in the per-project totals, so the totals add up to the day.
- Team detail marks every manual change (added, edited, deleted) and shows its reason next to it. The manager approves knowing what was changed by hand.
- A rejected week shows the manager's comment at the top, with the action to reopen it.

## Every screen has four states

| State | What the user sees |
| --- | --- |
| loading | a skeleton in the shape of the content |
| empty | one sentence and the next action, for example "No entries today. Start a timer to record your time." |
| error | what failed and a "Try again" button |
| success | the content |

## Accessibility

- Real `<button>`, `<label>`, `<table>` and `<dialog>` elements.
- A visible focus outline on everything that can be focused.
- Colour is never the only signal: a status badge also has a word.
- `aria-live="polite"` for status changes, not for the ticking timer.
- Respect `prefers-reduced-motion`.

## Building a screen

1. List the data and the actions. Mark the one main action.
2. Lay it out for 360 px first, then widen.
3. Build it with native elements, one SCSS file per component, BEM class names and the tokens. No component library.
4. Add the loading, empty and error states.
5. Check it at 360 px and 1280 px. Check keyboard focus.
