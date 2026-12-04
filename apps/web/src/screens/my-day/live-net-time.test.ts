import { Temporal, type Break, type WorkDay } from "@time-tracking/shared";
import { describe, expect, it } from "vitest";
import { liveNetMinutes } from "./live-net-time";

const workDay: WorkDay = {
  id: "8d4f1c9e-0a49-4f7c-9a52-3c1f1b7e2a10",
  clockedInAt: "2026-12-01T07:00:00.000Z",
  clockedOutAt: null,
};

const finishedBreak: Break = {
  id: "5b0e6a3d-2f7c-4a8e-b1d9-7c6e5f4a3b21",
  workDayId: workDay.id,
  startedAt: "2026-12-01T09:00:00.000Z",
  endedAt: "2026-12-01T09:30:00.000Z",
};

const runningBreak: Break = {
  id: "2c7a9e14-6b3d-4f05-8e21-9d4c3b2a1f60",
  workDayId: workDay.id,
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: null,
};

describe("liveNetMinutes", () => {
  it("R-5.8 counts from clock-in to now without the finished breaks", () => {
    const now = Temporal.Instant.from("2026-12-01T10:10:00Z");

    expect(liveNetMinutes(workDay, [finishedBreak], now)).toBe(160);
  });

  it("R-5.8 stands still during a running break", () => {
    const tenMinutesIntoBreak = Temporal.Instant.from("2026-12-01T10:10:00Z");
    const twentyMinutesIntoBreak = Temporal.Instant.from("2026-12-01T10:20:00Z");

    expect(liveNetMinutes(workDay, [finishedBreak, runningBreak], tenMinutesIntoBreak)).toBe(150);
    expect(liveNetMinutes(workDay, [finishedBreak, runningBreak], twentyMinutesIntoBreak)).toBe(
      150,
    );
  });
});
