import type { AuditRecord, Project } from "@time-tracking/shared";
import { useCallback, type ReactElement } from "react";
import { AUDIT_LOG_PAGE_SIZE } from "../../api/audit-log";
import { auditActionLabel } from "../../copy/audit-action-label";
import { dateTimeText } from "../../copy/time-text";
import { weekTitleText } from "../../copy/week-text";
import { useRemoteData } from "../../hooks/use-remote-data";
import { Button } from "../button/button";
import { ErrorPanel } from "../error-panel/error-panel";
import { FieldChanges } from "../field-changes/field-changes";
import { Skeleton } from "../skeleton/skeleton";
import "./audit-page.scss";

// The full audit log names the user each record is about. A user's own history does not.
type ShownAuditRecord = AuditRecord & { subject?: { name: string } };

export type AuditPageData = {
  records: readonly ShownAuditRecord[];
  projects: readonly Project[];
};

export type LoadAuditPage = (before: number | null) => Promise<AuditPageData>;

type AuditPageProps = {
  loadPage: LoadAuditPage;
  before: number | null;
  isLastPage: boolean;
  onShowOlder: (lastId: number) => void;
  errorTitle: string;
  emptyText: string;
};

function recordContextText(record: ShownAuditRecord): string {
  const weekText = record.week === null ? undefined : weekTitleText(record.week);
  return [record.subject?.name, weekText].filter((part) => part !== undefined).join(", ");
}

export function AuditPage({
  loadPage,
  before,
  isLastPage,
  onShowOlder,
  errorTitle,
  emptyText,
}: AuditPageProps): ReactElement {
  const loadThisPage = useCallback(() => loadPage(before), [loadPage, before]);
  const pageData = useRemoteData(loadThisPage);

  if (pageData.state.status === "loading") {
    return <Skeleton shapes={["block", "block"]} />;
  }
  if (pageData.state.status === "error") {
    return <ErrorPanel title={errorTitle} error={pageData.state.error} onRetry={pageData.retry} />;
  }
  const { records, projects } = pageData.state.data;
  if (records.length === 0) {
    return (
      <p className="audit-page__hint">
        {before === null ? emptyText : "There are no older records."}
      </p>
    );
  }
  const lastRecord = records.at(-1);
  // A full page may have more records behind it; a shorter one is the end of the list.
  const mayHaveOlder = isLastPage && records.length === AUDIT_LOG_PAGE_SIZE;

  return (
    <>
      <ol className="audit-page__list">
        {records.map((record) => (
          <li key={record.id} className="audit-page__record">
            <p className="audit-page__headline">
              <span className="audit-page__action">{auditActionLabel(record.action)}</span>
              <span>{recordContextText(record)}</span>
            </p>
            <p className="audit-page__meta">
              {dateTimeText(record.occurredAt)}, by {record.actor.name}
            </p>
            <FieldChanges
              oldValue={record.oldValue}
              newValue={record.newValue}
              projects={projects}
            />
            {record.reason !== null && <p className="audit-page__reason">{record.reason}</p>}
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
