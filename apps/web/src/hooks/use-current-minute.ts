import { Temporal, cutToMinute } from "@time-tracking/shared";
import { useEffect, useState } from "react";

const checkIntervalMilliseconds = 5000;

export function readCurrentMinute(): Temporal.Instant {
  return cutToMinute(Temporal.Now.instant());
}

// The state is a number, so React re-renders only when the minute actually changes.
export function useCurrentMinute(): Temporal.Instant {
  const [epochMilliseconds, setEpochMilliseconds] = useState(
    () => readCurrentMinute().epochMilliseconds,
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setEpochMilliseconds(readCurrentMinute().epochMilliseconds);
    }, checkIntervalMilliseconds);
    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  return Temporal.Instant.fromEpochMilliseconds(epochMilliseconds);
}
