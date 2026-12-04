import { overtimeCorrectionRequestSchema, parseDuration } from "@time-tracking/shared";
import { useId, useState, type SubmitEvent, type ReactElement } from "react";
import { bookOvertimeCorrection } from "../../api/overtime";
import { ActionError } from "../../components/action-error/action-error";
import { buttonClassName } from "../../components/button/button";
import { FormField } from "../../components/form-field/form-field";
import { ReasonField } from "../../components/reason-field/reason-field";
import { differenceText } from "../../copy/time-text";
import { useAction } from "../../hooks/use-action";
import "./admin-section.scss";

type CorrectionFormProps = {
  userId: string;
  onBooked: () => void;
};

// R-4.6.3 to R-4.6.5: plus or minus minutes, never zero, always with a reason.
export function CorrectionForm({ userId, onBooked }: CorrectionFormProps): ReactElement {
  const minutesId = useId();
  const [minutesText, setMinutesText] = useState("");
  const [reason, setReason] = useState("");
  const [bookedText, setBookedText] = useState("");
  const bookAction = useAction();
  const minutes = parseDuration(minutesText);
  const request = overtimeCorrectionRequestSchema.safeParse({ minutes, reason });
  const isMinutesTextInvalid = minutesText.trim() !== "" && (minutes === null || minutes === 0);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!request.success) {
      return;
    }
    const correction = request.data;
    bookAction.run(async () => {
      await bookOvertimeCorrection(userId, correction);
      setMinutesText("");
      setReason("");
      setBookedText(`Booked ${differenceText(correction.minutes)}.`);
      onBooked();
    });
  }

  return (
    <form className="admin-section__form" onSubmit={handleSubmit}>
      <FormField
        label="Hours and minutes"
        controlId={minutesId}
        hint="Use a sign: +1:30 adds time, -0:45 takes it away."
      >
        <input
          id={minutesId}
          className="form-field__control"
          type="text"
          autoComplete="off"
          required
          value={minutesText}
          onChange={(event) => {
            setMinutesText(event.target.value);
            setBookedText("");
          }}
          aria-describedby={`${minutesId}-hint`}
          aria-invalid={isMinutesTextInvalid}
        />
      </FormField>
      <p className="admin-section__field-error" aria-live="polite">
        {isMinutesTextInvalid ? "Use H:MM with a sign, like +1:30. Zero is not a correction." : ""}
      </p>
      <ReasonField label="Reason" value={reason} onChange={setReason} />
      <div>
        <button
          type="submit"
          className={buttonClassName("primary", true)}
          disabled={!request.success || bookAction.isPending}
        >
          Book correction
        </button>
      </div>
      <ActionError error={bookAction.error} />
      <p className="admin-section__hint" aria-live="polite">
        {bookedText}
      </p>
    </form>
  );
}
