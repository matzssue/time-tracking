import type { AuditRecord, Project } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { FieldChanges } from "../../components/field-changes/field-changes";
import { auditActionLabel } from "../../copy/audit-action-label";
import { dateTimeText } from "../../copy/time-text";
import "./manual-changes.scss";

type ManualChangesProps = {
  changes: readonly AuditRecord[];
  projects: readonly Project[];
};

export function ManualChanges({ changes, projects }: ManualChangesProps): ReactElement {
  return (
    <section className="manual-changes" aria-labelledby="manual-changes-title">
      <h2 className="manual-changes__title" id="manual-changes-title">
        Manual changes
      </h2>
      {changes.length === 0 ? (
        <p className="manual-changes__empty">No manual changes this week.</p>
      ) : (
        <ol className="manual-changes__list">
          {changes.map((change) => (
            <li key={change.id} className="manual-changes__item">
              <p className="manual-changes__what">
                {auditActionLabel(change.action)}
                <span className="manual-changes__when">
                  {" "}
                  {dateTimeText(change.occurredAt)}, by {change.actor.name}
                </span>
              </p>
              <FieldChanges
                oldValue={change.oldValue}
                newValue={change.newValue}
                projects={projects}
              />
              <p className="manual-changes__reason">{change.reason ?? "No reason given"}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
