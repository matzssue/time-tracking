import { approvedHoursQuerySchema, previousMonthOf } from "@time-tracking/shared";
import { useId, useState, type SubmitEvent, type ReactElement } from "react";
import { fetchApprovedHoursCsv } from "../../api/exports";
import { ActionError } from "../../components/action-error/action-error";
import { buttonClassName } from "../../components/button/button";
import { FormField } from "../../components/form-field/form-field";
import { useAction } from "../../hooks/use-action";
import { readCurrentMinute } from "../../hooks/use-current-minute";
import "./admin-section.scss";

// The URL is revoked after the click has been handled, because some browsers start the
// download only then.
function saveFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

// R-4.9.1. The file is fetched first, so a refused export shows its error next to the
// button instead of sending the browser to a JSON error page.
export function AdminExport(): ReactElement {
  const monthId = useId();
  const [month, setMonth] = useState(() => previousMonthOf(readCurrentMinute()).toString());
  const downloadAction = useAction();
  const query = approvedHoursQuerySchema.safeParse({ month });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!query.success) {
      return;
    }
    const exportQuery = query.data;
    downloadAction.run(async () => {
      const file = await fetchApprovedHoursCsv(exportQuery);
      saveFile(file, `approved-hours-${exportQuery.month}.csv`);
    });
  }

  return (
    <section className="admin-section" aria-labelledby="admin-export-title">
      <h2 className="admin-section__title" id="admin-export-title">
        Export approved hours
      </h2>
      <p className="admin-section__hint">
        One row per entry and per Unassigned stretch, from approved weeks only. Times in Berlin
        time, durations as H:MM.
      </p>
      <form className="admin-section__form" onSubmit={handleSubmit}>
        <FormField label="Month" controlId={monthId} hint="Format YYYY-MM, for example 2026-11.">
          <input
            id={monthId}
            className="form-field__control"
            type="month"
            required
            value={month}
            onChange={(event) => {
              setMonth(event.target.value);
            }}
            aria-describedby={`${monthId}-hint`}
          />
        </FormField>
        <div>
          <button
            type="submit"
            className={buttonClassName("primary", true)}
            disabled={!query.success || downloadAction.isPending}
          >
            Download CSV
          </button>
        </div>
        <ActionError error={downloadAction.error} />
      </form>
    </section>
  );
}
