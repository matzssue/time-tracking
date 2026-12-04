import type { LoginUser, UserRole } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { fetchLoginUsers, logIn } from "../../api/session";
import { ActionError } from "../../components/action-error/action-error";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useAction } from "../../hooks/use-action";
import { useRemoteData } from "../../hooks/use-remote-data";
import "./login-screen.scss";

const roleLabels: Record<UserRole, string> = {
  employee: "Employee",
  manager: "Manager",
  admin: "Admin",
};

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }): ReactElement {
  const users = useRemoteData(fetchLoginUsers);
  const login = useAction();

  function signInAs(user: LoginUser): void {
    login.run(async () => {
      await logIn(user.id);
      onSignedIn();
    });
  }

  function renderUsers(): ReactElement {
    if (users.state.status === "loading") {
      return <Skeleton shapes={["button", "button", "button"]} />;
    }
    if (users.state.status === "error") {
      return (
        <ErrorPanel
          title="The list of users could not be loaded."
          error={users.state.error}
          onRetry={users.retry}
        />
      );
    }
    if (users.state.data.length === 0) {
      return <p className="login-screen__empty">No users yet. Run the seed script to add them.</p>;
    }
    return (
      <ul className="login-screen__list">
        {users.state.data.map((user) => (
          <li key={user.id}>
            <button
              type="button"
              className="login-screen__user"
              onClick={() => {
                signInAs(user);
              }}
              disabled={login.isPending}
            >
              <span className="login-screen__user-name">{user.name}</span>
              <span className="login-screen__user-role">{roleLabels[user.role]}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <main className="login-screen">
      <h1 className="login-screen__title">Sign in</h1>
      <p className="login-screen__hint">Development login: pick a user to continue as them.</p>
      {renderUsers()}
      <ActionError error={login.error} />
    </main>
  );
}
