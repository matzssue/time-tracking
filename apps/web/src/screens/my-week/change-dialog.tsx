import {
  useEffect,
  useId,
  useRef,
  type ReactElement,
  type ReactNode,
  type SubmitEvent,
  type SyntheticEvent,
} from "react";
import { ActionError } from "../../components/action-error/action-error";
import { Button, buttonClassName, type ButtonVariant } from "../../components/button/button";
import { useAction } from "../../hooks/use-action";
import "./change-dialog.scss";

type ChangeDialogProps = {
  title: string;
  submitLabel: string;
  submitVariant?: ButtonVariant;
  save: () => Promise<void>;
  onSaved: () => void;
  onClose: () => void;
  children: ReactNode;
};

// The parent renders the dialog only while it is open and unmounts it in `onClose`.
// Closing through `close()` first lets the browser move focus back to the button that opened it.
export function ChangeDialog({
  title,
  submitLabel,
  submitVariant = "primary",
  save,
  onSaved,
  onClose,
  children,
}: ChangeDialogProps): ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const saveAction = useAction();

  // React's strict mode runs this effect twice, so the dialog is opened only if it is not open yet.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  function closeDialog(): void {
    dialogRef.current?.close();
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    saveAction.run(async () => {
      await save();
      closeDialog();
      onSaved();
    });
  }

  // Escape fires `cancel`. While a save is running, closing would hide its error.
  function handleEscape(event: SyntheticEvent<HTMLDialogElement>): void {
    if (saveAction.isPending) {
      event.preventDefault();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="change-dialog"
      aria-labelledby={titleId}
      onCancel={handleEscape}
      onClose={onClose}
    >
      <h2 className="change-dialog__title" id={titleId}>
        {title}
      </h2>
      <form className="change-dialog__form" onSubmit={handleSubmit}>
        {children}
        <ActionError error={saveAction.error} />
        <div className="change-dialog__buttons">
          <button
            type="submit"
            className={buttonClassName(submitVariant, true)}
            disabled={saveAction.isPending}
          >
            {submitLabel}
          </button>
          <Button isFullWidth onClick={closeDialog} disabled={saveAction.isPending}>
            Cancel
          </Button>
        </div>
      </form>
    </dialog>
  );
}
