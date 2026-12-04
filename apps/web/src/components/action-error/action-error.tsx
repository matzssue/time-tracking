import type { ReactElement } from "react";
import { errorMessageFor } from "../../copy/error-message";
import "./action-error.scss";

export function ActionError({ error }: { error: unknown }): ReactElement {
  return (
    <p className="action-error" aria-live="polite">
      {error === null ? "" : errorMessageFor(error)}
    </p>
  );
}
