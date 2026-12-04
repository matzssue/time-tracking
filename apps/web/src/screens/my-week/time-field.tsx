import { useId, type ReactElement } from "react";
import { FormField } from "../../components/form-field/form-field";

type TimeFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
};

// A native time input always reports its value as 24-hour "HH:MM".
export function TimeField({ label, value, onChange, hint }: TimeFieldProps): ReactElement {
  const controlId = useId();

  return (
    <FormField label={label} controlId={controlId} hint={hint}>
      <input
        id={controlId}
        className="form-field__control"
        type="time"
        required
        value={value}
        aria-describedby={hint === undefined ? undefined : `${controlId}-hint`}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </FormField>
  );
}
