import { useCallback, type ReactElement } from "react";
import { AUDIT_LOG_PAGE_SIZE, fetchAuditLogPage } from "../../api/audit-log";
import { Button } from "../../components/button/button";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { FieldChanges } from "../../components/field-changes/field-changes";
import { Skeleton } from "../../components/skeleton/skeleton";
import { auditActionLabel } from "../../copy/audit-action-label";
import { dateTimeText } from "../../copy/time-text";
import { weekTitleText } from "../../copy/week-text";
import { useRemoteData } from "../../hooks/use-remote-data";
import "./audit-log.scss";

type AuditLogPageProps = {
  before: number | null;
  isLastPage: boolean;
  onShowOlder: (lastId: number) => void;
};

export function AuditLogPage({ before, isLastPage, onShowOlder }: AuditLogPageProps): ReactElement {
  const loadPage = useCallback(() => fetchAuditLogPage(before), [before]);
  const pageData = useRemoteData(loadPage);

  if (pageData.state.status === "loading") {
    return <Skeleton shapes={["block", "block"]} />;
  }
  if (pageData.state.status === "error") {
    return (
      <ErrorPanel
        title="The audit log could not be loaded."
        error={pageData.state.error}
        onRetry={pageData.retry}
      />
    );
  }
  const { records, projects } = pageData.state.data;
  if (records.length === 0) {
    return (
      <p className="audit-log__hint">
        {before === null ? "Nothing has been recorded yet." : "There are no older records."}
      </p>
    );
  }
  const lastRecord = records.at(-1);
  // A full page may have more records behind it; a shorter one is the end of the log.
  const mayHaveOlder = isLastPage && records.length === AUDIT_LOG_PAGE_SIZE;

  return (
    <>
      <ol className="audit-log__list">
        {records.map((record) => (
          <li key={record.id} className="audit-log__record">
            <p className="audit-log__headline">
              <span className="audit-log__action">{auditActionLabel(record.action)}</span>
              <span className="audit-log__subject">
                {record.subject.name}
                {record.week !== null && `, ${weekTitleText(record.week)}`}
              </span>
            </p>
            <p className="audit-log__meta">
              {dateTimeText(record.occurredAt)}, by {record.actor.name}
            </p>
            <FieldChanges
              oldValue={record.oldValue}
              newValue={record.newValue}
              projects={projects}
            />
            {record.reason !== null && <p className="audit-log__reason">{record.reason}</p>}
          </li>
        ))}
      </ol>
      {mayHaveOlder && lastRecord !== undefined && (
        <div>
          <Button
            isFullWidth
            onClick={() => {
              onShowOlder(lastRecord.id);
            }}
          >
            Show older
          </Button>
        </div>
      )}
    </>
  );
}
