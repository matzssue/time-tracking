import { useState, type ReactElement } from "react";
import { AuditPage, type LoadAuditPage } from "./audit-page";

type AuditPagesProps = {
  loadPage: LoadAuditPage;
  errorTitle: string;
  emptyText: string;
};

// R-4.8.14, R-4.8.15: each page loads the records older than the last one on the page before.
export function AuditPages({ loadPage, errorTitle, emptyText }: AuditPagesProps): ReactElement {
  const [olderPageStarts, setOlderPageStarts] = useState<number[]>([]);
  const pageStarts = [null, ...olderPageStarts];

  function showOlderThan(lastId: number): void {
    setOlderPageStarts((previousStarts) => [...previousStarts, lastId]);
  }

  return (
    <>
      {pageStarts.map((before, index) => (
        <AuditPage
          key={before ?? "newest"}
          loadPage={loadPage}
          before={before}
          isLastPage={index === pageStarts.length - 1}
          onShowOlder={showOlderThan}
          errorTitle={errorTitle}
          emptyText={emptyText}
        />
      ))}
    </>
  );
}
