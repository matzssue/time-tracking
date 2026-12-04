---
name: writing-style
description: Plain-English writing rules for the README, docs, commit bodies, UI copy and review notes. Use whenever writing prose that a person will read.
---

# Writing style

Write like an engineer explaining their work to a colleague. Short, concrete, honest.

## Rules

- Short sentences. One idea per sentence.
- Active voice: "The API returns 404", not "404 is returned".
- Concrete over general: name the table, the constraint, the status code, the number.
- Give the reason with "because". A decision without a reason is not a decision.
- Say what is missing or weak plainly. Do not hide it in soft words.
- Use the terms from the task consistently: clock in, clock out, work day, timer, break, entry, timesheet, ISO week, work model, target hours, overtime account, correction, audit log.
- Headings and lists are for structure, not decoration. A paragraph is fine when the thought is connected.

## Avoid

- Filler and hype: "robust", "seamless", "powerful", "leverage", "comprehensive", "cutting-edge", "state-of-the-art", "streamline", "delve", "elevate", "empower", "effortless".
- Empty openers and closers: "In this section we will...", "It's worth noting that...", "In conclusion...".
- Hedging stacks: "might potentially", "could possibly".
- Emoji, exclamation marks, bold on every other phrase.
- Long dashes as a habit. Use a full stop or a comma.
- Words that claim quality instead of showing it: "clean", "elegant", "best-in-class". Show the test or the constraint instead.

## README

The task requires these parts. Keep each one short.

1. How to start the project, in at most five commands.
2. The data model, as a table or a Mermaid diagram.
3. The most important decisions and why.
4. What was left out on purpose.
5. Known weaknesses.
6. Where and how AI tools were used.
7. Helper libraries, one sentence each on why they are needed.

## Example

Bad: "We leverage a robust, database-level mechanism to seamlessly ensure data integrity."

Good: "A partial unique index on `work_days (user_id) where clocked_out_at is null` makes a second open work day impossible, even when two requests arrive at the same time."
