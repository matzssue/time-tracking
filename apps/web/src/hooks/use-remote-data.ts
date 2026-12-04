import { useCallback, useEffect, useState } from "react";

export type RemoteData<Data> =
  { status: "loading" } | { status: "error"; error: unknown } | { status: "success"; data: Data };

export type RemoteDataControls<Data> = {
  state: RemoteData<Data>;
  retry: () => void;
  refresh: () => void;
  show: (data: Data) => void;
};

// `load` must keep its identity between renders (a module function or useCallback),
// otherwise every render would start a new request.
export function useRemoteData<Data>(load: () => Promise<Data>): RemoteDataControls<Data> {
  const [state, setState] = useState<RemoteData<Data>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => {
        if (isCurrent) setState({ status: "success", data });
      },
      (error: unknown) => {
        if (isCurrent) setState({ status: "error", error });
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
    setState({ status: "loading" });
    refresh();
  }, [refresh]);

  const show = useCallback((data: Data) => {
    setState({ status: "success", data });
  }, []);

  return { state, retry, refresh, show };
}
