import type { Project } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { changedFields } from "./changed-fields";
import "./field-changes.scss";

type FieldChangesProps = {
  oldValue: unknown;
  newValue: unknown;
  projects: readonly Project[] | null;
};

export function FieldChanges({
  oldValue,
  newValue,
  projects,
}: FieldChangesProps): ReactElement | null {
  const changes = changedFields(oldValue, newValue, projects);
  if (changes.length === 0) {
    return null;
  }

  return (
    <dl className="field-changes">
      {changes.map(({ field, before, after }) => (
        <div key={field} className="field-changes__row">
          <dt className="field-changes__field">{field}</dt>
          <dd className="field-changes__values">
            {before !== null && <del className="field-changes__before">{before}</del>}
            {before !== null && after !== null && " → "}
            {after !== null && <ins className="field-changes__after">{after}</ins>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
