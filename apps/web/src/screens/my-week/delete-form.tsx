import { deleteRequestSchema, type DeleteRequest } from "@time-tracking/shared";
import { useState, type ReactElement } from "react";
import { ReasonField } from "../../components/reason-field/reason-field";
import { ChangeDialog } from "./change-dialog";
import { parseChangeRequest } from "./parse-change-request";
import { reasonHint } from "./reason-hint";

type DeleteFormProps = {
  title: string;
  recordText: string;
  deleteRecord: (request: DeleteRequest) => Promise<void>;
  onDeleted: () => void;
  onClose: () => void;
};

export function DeleteForm({
  title,
  recordText,
  deleteRecord,
  onDeleted,
  onClose,
}: DeleteFormProps): ReactElement {
  const [reason, setReason] = useState("");

  async function save(): Promise<void> {
    await deleteRecord(parseChangeRequest(deleteRequestSchema, { reason }));
  }

  return (
    <ChangeDialog
      title={title}
      submitLabel="Delete"
      submitVariant="danger"
      save={save}
      onSaved={onDeleted}
      onClose={onClose}
    >
      <p className="change-dialog__record">{recordText}</p>
      <p className="change-dialog__note">This can't be undone.</p>
      <ReasonField label="Reason" value={reason} onChange={setReason} hint={reasonHint} />
    </ChangeDialog>
  );
}
