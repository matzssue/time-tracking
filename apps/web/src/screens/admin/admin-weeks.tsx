import { useState, type ReactElement } from "react";
import { ApprovedWeeks } from "./approved-weeks";
import { PersonPicker } from "./person-picker";
import "./admin-section.scss";

// R-5.19: the admin reopens an approved week from its detail view, which shows Reopen.
export function AdminWeeks(): ReactElement {
  const [selectedUserId, setSelectedUserId] = useState("");

  return (
    <section className="admin-section" aria-labelledby="admin-weeks-title">
      <h2 className="admin-section__title" id="admin-weeks-title">
        Reopen an approved week
      </h2>
      <p className="admin-section__hint">
        Choose a person, then open one of their approved weeks and reopen it there.
      </p>
      <PersonPicker selectedUserId={selectedUserId} onSelect={setSelectedUserId} />
      {selectedUserId !== "" && <ApprovedWeeks key={selectedUserId} userId={selectedUserId} />}
    </section>
  );
}
