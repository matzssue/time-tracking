import { useSyncExternalStore } from "react";

function subscribeToHashChanges(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
  };
}

function readHash(): string {
  return window.location.hash;
}

export function useHash(): string {
  return useSyncExternalStore(subscribeToHashChanges, readHash);
}
