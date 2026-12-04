import type { User } from "@time-tracking/shared";
import type { ReactElement, ReactNode } from "react";
import { logOut } from "../../api/session";
import { useAction } from "../../hooks/use-action";
import { navigationItemsFor } from "../../navigation/navigation-items";
import type { Route } from "../../navigation/route";
import { ActionError } from "../action-error/action-error";
import { Button } from "../button/button";
import "./shell.scss";

type ShellProps = {
  user: User;
  activeScreen: Route["screen"];
  onSignedOut: () => void;
  children: ReactNode;
};

export function Shell({ user, activeScreen, onSignedOut, children }: ShellProps): ReactElement {
  const signOut = useAction();
  const navigationItems = navigationItemsFor(user.role);
  const hasNavigation = navigationItems.length > 0;

  function handleSignOut(): void {
    signOut.run(async () => {
      await logOut();
      // The next user starts on their role's first screen, not on this user's page.
      window.location.hash = "";
      onSignedOut();
    });
  }

  return (
    <div className={hasNavigation ? "shell shell--with-navigation" : "shell"}>
      <header className="shell__top-bar">
        <span className="shell__product-name">Time Tracking</span>
        {hasNavigation && (
          <nav className="shell__navigation" aria-label="Main">
            {navigationItems.map((item) => (
              <a
                key={item.screen}
                className="shell__navigation-link"
                href={item.href}
                aria-current={item.screen === activeScreen ? "page" : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
        <div className="shell__account">
          <span className="shell__user-name">{user.name}</span>
          <Button onClick={handleSignOut} disabled={signOut.isPending}>
            Sign out
          </Button>
        </div>
      </header>
      <ActionError error={signOut.error} />
      <main className="shell__main">{children}</main>
    </div>
  );
}
