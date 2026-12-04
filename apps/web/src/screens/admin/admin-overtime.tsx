import { useState, type ReactElement } from "react";
import { PersonOvertime } from "./person-overtime";
import { PersonPicker } from "./person-picker";
import "./admin-section.scss";

export function AdminOvertime(): ReactElement {
  const [selectedUserId, setSelectedUserId] = useState("");

  return (
    <section className="admin-section" aria-labelledby="admin-overtime-title">
      <h2 className="admin-section__title" id="admin-overtime-title">
        Overtime accounts
      </h2>
      <PersonPicker selectedUserId={selectedUserId} onSelect={setSelectedUserId} />
      {selectedUserId !== "" && <PersonOvertime key={selectedUserId} userId={selectedUserId} />}
    </section>
  );
}
