import { useEffect, type ReactElement } from "react";
import { SESSION_ENDED_EVENT } from "./api/client";
import { fetchCurrentUser } from "./api/session";
import { ErrorPanel } from "./components/error-panel/error-panel";
import { Skeleton } from "./components/skeleton/skeleton";
import { isSignedOutError } from "./copy/error-message";
import { useRemoteData } from "./hooks/use-remote-data";
import { LoginScreen } from "./screens/login/login-screen";
import { SignedInApp } from "./signed-in-app";
import "./app.scss";

export function App(): ReactElement {
  const currentUser = useRemoteData(fetchCurrentUser);
  const reloadCurrentUser = currentUser.retry;

  useEffect(() => {
    window.addEventListener(SESSION_ENDED_EVENT, reloadCurrentUser);
    return () => {
      window.removeEventListener(SESSION_ENDED_EVENT, reloadCurrentUser);
    };
  }, [reloadCurrentUser]);

  if (currentUser.state.status === "success") {
    return <SignedInApp user={currentUser.state.data} onSignedOut={reloadCurrentUser} />;
  }
  if (currentUser.state.status === "error" && isSignedOutError(currentUser.state.error)) {
    return <LoginScreen onSignedIn={reloadCurrentUser} />;
  }
  return (
    <main className="app">
      {currentUser.state.status === "loading" ? (
        <Skeleton shapes={["heading", "block"]} />
      ) : (
        <ErrorPanel
          title="Your account could not be loaded."
          error={currentUser.state.error}
          onRetry={reloadCurrentUser}
        />
      )}
    </main>
  );
}
