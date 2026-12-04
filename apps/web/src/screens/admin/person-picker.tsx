import { useId, type ReactElement } from "react";
import { fetchTeam } from "../../api/team";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { FormField } from "../../components/form-field/form-field";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";

type PersonPickerProps = {
  selectedUserId: string;
  onSelect: (userId: string) => void;
};

// "" means nobody is chosen yet.
export function PersonPicker({ selectedUserId, onSelect }: PersonPickerProps): ReactElement {
  const controlId = useId();
  const teamData = useRemoteData(fetchTeam);

  if (teamData.state.status === "loading") {
    return <Skeleton shapes={["button"]} />;
  }
  if (teamData.state.status === "error") {
    return (
      <ErrorPanel
        title="The list of people could not be loaded."
        error={teamData.state.error}
        onRetry={teamData.retry}
      />
    );
  }
  if (teamData.state.data.length === 0) {
    return <p>There are no employees or managers yet.</p>;
  }

  return (
    <FormField label="Person" controlId={controlId}>
      <select
        id={controlId}
        className="form-field__control"
        value={selectedUserId}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        <option value="">Choose a person</option>
        {teamData.state.data.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </select>
    </FormField>
  );
}
