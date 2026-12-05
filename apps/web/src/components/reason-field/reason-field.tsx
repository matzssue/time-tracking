import { useId, type ReactElement } from "react";
import { FormField } from "../form-field/form-field";

type ReasonFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
};

export function ReasonField({ label, value, onChange, hint }: ReasonFieldProps): ReactElement {
  const controlId = useId();

  return (
    <FormField label={`${label} (required)`} controlId={controlId} hint={hint}>
      <textarea
        id={controlId}
        className="form-field__control"
        required
        maxLength={500}
        rows={3}
        value={value}
        aria-describedby={hint === undefined ? undefined : `${controlId}-hint`}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </FormField>
  );
}
