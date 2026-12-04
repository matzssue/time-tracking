import type { ReactElement, ReactNode } from "react";
import "./form-field.scss";

type FormFieldProps = {
  label: string;
  controlId: string;
  hint?: string;
  children: ReactNode;
};

export function FormField({ label, controlId, hint, children }: FormFieldProps): ReactElement {
  return (
    <div className="form-field">
      <label className="form-field__label" htmlFor={controlId}>
        {label}
      </label>
      {children}
      {hint !== undefined && (
        <p className="form-field__hint" id={`${controlId}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}
