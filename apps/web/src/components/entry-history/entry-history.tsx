import { useCallback, useState, type ReactElement } from "react";
import { fetchUserHistoryPage } from "../../api/audit-log";
import { AuditPages } from "../audit-pages/audit-pages";
import { Button } from "../button/button";
import "./entry-history.scss";

type EntryHistoryProps = {
  userId: string;
  revision?: number;
};

// R-4.8.15, O-22. It starts closed, so a week view does not load a history nobody opens.
// A new `revision` reloads the open history from its newest page.
export function EntryHistory({ userId, revision }: EntryHistoryProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const loadPage = useCallback(
    (before: number | null) => fetchUserHistoryPage(userId, before),
    [userId],
  );

  return (
    <section className="entry-history" aria-labelledby="entry-history-title">
      <div className="entry-history__header">
        <h2 className="entry-history__title" id="entry-history-title">
          Entry history
        </h2>
        <Button
          aria-expanded={isOpen}
          aria-controls="entry-history-records"
          onClick={() => {
            setIsOpen((wasOpen) => !wasOpen);
          }}
        >
          {isOpen ? "Hide history" : "Show history"}
        </Button>
      </div>
      <p className="entry-history__hint">
        Every change to work days, breaks and entries, newest first.
      </p>
      <div className="entry-history__records" id="entry-history-records" hidden={!isOpen}>
        {isOpen && (
          <AuditPages
            key={revision}
            loadPage={loadPage}
            errorTitle="The history could not be loaded."
            emptyText="No changes recorded yet."
          />
        )}
      </div>
    </section>
  );
}
