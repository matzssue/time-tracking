import type { ReactElement } from "react";
import { fetchAuditLogPage } from "../../api/audit-log";
import { AuditPages } from "../../components/audit-pages/audit-pages";
import "./audit-log.scss";

export function AuditLog(): ReactElement {
  return (
    <section className="audit-log" aria-labelledby="audit-log-title">
      <h2 className="audit-log__title" id="audit-log-title">
        Audit log
      </h2>
      <p className="audit-log__hint">Every recorded change, newest first.</p>
      <AuditPages
        loadPage={fetchAuditLogPage}
        errorTitle="The audit log could not be loaded."
        emptyText="Nothing has been recorded yet."
      />
    </section>
  );
}
