import { useCallback, type ReactElement } from "react";
import { fetchOvertimeAccount } from "../../api/overtime";
import { ErrorPanel } from "../../components/error-panel/error-panel";
import { OvertimeAccount } from "../../components/overtime-account/overtime-account";
import { Skeleton } from "../../components/skeleton/skeleton";
import { useRemoteData } from "../../hooks/use-remote-data";
import { weekHash } from "../../navigation/route";
import "./my-overtime.scss";

// R-4.6.6, R-4.6.7: the employee sees their balance and the weeks and corrections behind it.
export function MyOvertime({ userId }: { userId: string }): ReactElement {
  const loadAccount = useCallback(() => fetchOvertimeAccount(userId), [userId]);
  const accountData = useRemoteData(loadAccount);

  return (
    <section className="my-overtime" aria-labelledby="my-overtime-title">
      <h2 className="my-overtime__title" id="my-overtime-title">
        Overtime account
      </h2>
      {accountData.state.status === "loading" && <Skeleton shapes={["line", "block"]} />}
      {accountData.state.status === "error" && (
        <ErrorPanel
          title="Your overtime account could not be loaded."
          error={accountData.state.error}
          onRetry={accountData.retry}
        />
      )}
      {accountData.state.status === "success" && (
        <OvertimeAccount account={accountData.state.data} weekHref={weekHash} />
      )}
    </section>
  );
}
