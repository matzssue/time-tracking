import { useState, type ReactElement } from "react";
import { AuditLogPage } from "./audit-log-page";
import "./audit-log.scss";

// Each page loads the records older than the last one shown on the page before (R-4.8.14).
export function AuditLog(): ReactElement {
  const [olderPageStarts, setOlderPageStarts] = useState<number[]>([]);
  const pageStarts = [null, ...olderPageStarts];

  function showOlderThan(lastId: number): void {
    setOlderPageStarts((previousStarts) => [...previousStarts, lastId]);
  }

  return (
    <section className="audit-log" aria-labelledby="audit-log-title">
      <h2 className="audit-log__title" id="audit-log-title">
        Audit log
      </h2>
      <p className="audit-log__hint">Every recorded change, newest first.</p>
      {pageStarts.map((before, index) => (
        <AuditLogPage
          key={before ?? "newest"}
          before={before}
          isLastPage={index === pageStarts.length - 1}
          onShowOlder={showOlderThan}
        />
      ))}
    </section>
  );
}
