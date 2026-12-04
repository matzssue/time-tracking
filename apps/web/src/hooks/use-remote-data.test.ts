import { describe, expect, it } from "vitest";
import { shownRemoteData } from "./use-remote-data";

describe("shownRemoteData", () => {
  it("keeps the previous data on screen, marked as updating, while a newer load is in flight", () => {
    const previousWeek = { status: "success", data: "week 48" } as const;

    expect(shownRemoteData(previousWeek, false)).toEqual({ state: previousWeek, isUpdating: true });
  });
});
