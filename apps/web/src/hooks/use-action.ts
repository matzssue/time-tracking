import { useState } from "react";

export type ActionControls = {
  isPending: boolean;
  error: unknown;
  run: (action: () => Promise<void>) => void;
};

export function useAction(): ActionControls {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function runAndKeepError(action: () => Promise<void>): Promise<void> {
    setIsPending(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught);
    } finally {
      setIsPending(false);
    }
  }

  function run(action: () => Promise<void>): void {
    void runAndKeepError(action);
  }

  return { isPending, error, run };
}
