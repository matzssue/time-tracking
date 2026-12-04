import type { ReactElement } from "react";
import { errorMessageFor } from "../../copy/error-message";
import { Button } from "../button/button";
import "./error-panel.scss";

type ErrorPanelProps = {
  title: string;
  error: unknown;
  onRetry: () => void;
};

export function ErrorPanel({ title, error, onRetry }: ErrorPanelProps): ReactElement {
  return (
    <section className="error-panel" role="alert">
      <h2 className="error-panel__title">{title}</h2>
      <p className="error-panel__message">{errorMessageFor(error)}</p>
      <Button onClick={onRetry}>Try again</Button>
    </section>
  );
}
