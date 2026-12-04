import {
  breakSchema,
  overtimeCorrectionSchema,
  timeEntrySchema,
  workDaySchema,
  type Project,
} from "@time-tracking/shared";
import { entryLabel } from "../../copy/entry-label";
import { dateTimeText, differenceText } from "../../copy/time-text";

// `before` is null when the record did not exist yet, `after` is null when it was deleted.
export type FieldChange = { field: string; before: string | null; after: string | null };

// `value` is what was stored and decides whether the field changed; `text` is what is shown.
// Two projects can show the same text ("Former project"), so the text cannot decide.
type FieldValue = { value: string; text: string };

const correctionValueSchema = overtimeCorrectionSchema.pick({ minutes: true });

function instantField(instant: string): FieldValue {
  return { value: instant, text: dateTimeText(instant) };
}

function endField(endedAt: string | null): FieldValue {
  return endedAt === null ? { value: "running", text: "running" } : instantField(endedAt);
}

// An audit value is the record as the API showed it, or null. An entry is tried before a
// break, because an entry also has every field of a break.
function fieldValuesOf(
  value: unknown,
  projects: readonly Project[] | null,
): Map<string, FieldValue> {
  const entry = timeEntrySchema.safeParse(value);
  if (entry.success) {
    const { startedAt, endedAt, projectId, category } = entry.data;
    return new Map([
      ["Start", instantField(startedAt)],
      ["End", endField(endedAt)],
      [
        "Project or category",
        { value: projectId ?? category ?? "", text: entryLabel(entry.data, projects) },
      ],
    ]);
  }
  const breakRecord = breakSchema.safeParse(value);
  if (breakRecord.success) {
    return new Map([
      ["Start", instantField(breakRecord.data.startedAt)],
      ["End", endField(breakRecord.data.endedAt)],
    ]);
  }
  const workDay = workDaySchema.safeParse(value);
  if (workDay.success) {
    return new Map([
      ["Clock in", instantField(workDay.data.clockedInAt)],
      ["Clock out", endField(workDay.data.clockedOutAt)],
    ]);
  }
  const correction = correctionValueSchema.safeParse(value);
  if (correction.success) {
    const { minutes } = correction.data;
    return new Map([["Correction", { value: String(minutes), text: differenceText(minutes) }]]);
  }
  return new Map();
}

export function changedFields(
  oldValue: unknown,
  newValue: unknown,
  projects: readonly Project[] | null,
): FieldChange[] {
  const beforeValues = fieldValuesOf(oldValue, projects);
  const afterValues = fieldValuesOf(newValue, projects);
  const fields = new Set([...beforeValues.keys(), ...afterValues.keys()]);
  return [...fields].flatMap((field) => {
    const before = beforeValues.get(field);
    const after = afterValues.get(field);
    if (before?.value === after?.value) {
      return [];
    }
    return [{ field, before: before?.text ?? null, after: after?.text ?? null }];
  });
}
