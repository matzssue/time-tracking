import type { IsoWeek } from "@time-tracking/shared";
import { useCallback, type ReactElement } from "react";
import { fetchOvertimeAccount } from "../../api/overtime";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { OvertimeAccount } from "../../components/overtime-account/overtime-account";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";
import { teamWeekHash } from "../../navigation/route";
import { CorrectionForm } from "./correction-form";
import "./admin-section.scss";

export function PersonOvertime({ userId }: { userId: string }): ReactElement {
  const loadAccount = useCallback(() => fetchOvertimeAccount(userId), [userId]);
  const accountData = useRemoteData(loadAccount);

  if (accountData.state.status === "loading") {
    return <Skeleton shapes={["line", "block"]} />;
  }
  if (accountData.state.status === "error") {
    return (
      <ErrorPanel
        title="The overtime account could not be loaded."
        error={accountData.state.error}
        onRetry={accountData.retry}
      />
    );
  }

  return (
    <>
      <OvertimeAccount
        account={accountData.state.data}
        weekHref={(week: IsoWeek) => teamWeekHash(userId, week)}
      />
      <h3 className="admin-section__subtitle">Book a correction</h3>
      <CorrectionForm userId={userId} onBooked={accountData.refresh} />
    </>
  );
}
