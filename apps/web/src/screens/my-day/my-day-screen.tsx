import type { ReactElement } from "react";
import { fetchProjects } from "../../api/projects";
import { fetchToday } from "../../api/time-recording";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";
import { MyDayContent } from "./my-day-content";
import "./my-day-screen.scss";

export function MyDayScreen({ userId }: { userId: string }): ReactElement {
  const today = useRemoteData(fetchToday);
  const projects = useRemoteData(fetchProjects);

  function renderContent(): ReactElement {
    if (today.state.status === "loading") {
      return <Skeleton shapes={["line", "timer", "button", "block"]} />;
    }
    if (today.state.status === "error") {
      return (
        <ErrorPanel
          title="Today's time could not be loaded."
          error={today.state.error}
          onRetry={today.retry}
        />
      );
    }
    return (
      <MyDayContent
        userId={userId}
        today={today.state.data}
        projects={projects}
        onTodayChange={today.show}
      />
    );
  }

  return (
    <div className="my-day-screen">
      <h1 className="my-day-screen__title">My day</h1>
      {renderContent()}
    </div>
  );
}
