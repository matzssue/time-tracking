import { useCallback, useEffect, useState } from "react";

export type RemoteData<Data> =
  { status: "loading" } | { status: "error"; error: unknown } | { status: "success"; data: Data };

export type RemoteDataControls<Data> = {
  state: RemoteData<Data>;
  isUpdating: boolean;
  retry: () => void;
  refresh: () => void;
  show: (data: Data) => void;
};

type ShownRemoteData<Data> = { state: RemoteData<Data>; isUpdating: boolean };

// Data loaded by an earlier `load` stays on screen, marked as updating, until the newer request
// settles. An earlier error is not shown for the newer request, which is still loading.
export function shownRemoteData<Data>(
  settled: RemoteData<Data>,
  isFromCurrentLoad: boolean,
): ShownRemoteData<Data> {
  if (isFromCurrentLoad) {
    return { state: settled, isUpdating: false };
  }
  if (settled.status === "error") {
    return { state: { status: "loading" }, isUpdating: false };
  }
  return { state: settled, isUpdating: settled.status === "success" };
}

type Settled<Data> = { state: RemoteData<Data>; load: () => Promise<Data> };

// `load` must keep its identity between renders (a module function or useCallback),
// otherwise every render would start a new request.
export function useRemoteData<Data>(load: () => Promise<Data>): RemoteDataControls<Data> {
  const [settled, setSettled] = useState<Settled<Data>>({ state: { status: "loading" }, load });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => {
        if (isCurrent) setSettled({ state: { status: "success", data }, load });
      },
      (error: unknown) => {
        if (isCurrent) setSettled({ state: { status: "error", error }, load });
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [load, attempt]);

  const refresh = useCallback(() => {
    setAttempt((previousAttempt) => previousAttempt + 1);
  }, []);

  const retry = useCallback(() => {
    setSettled((previous) => ({ ...previous, state: { status: "loading" } }));
    refresh();
  }, [refresh]);

  const show = useCallback((data: Data) => {
    setSettled((previous) => ({ ...previous, state: { status: "success", data } }));
  }, []);

  const { state, isUpdating } = shownRemoteData(settled.state, settled.load === load);
  return { state, isUpdating, retry, refresh, show };
}
