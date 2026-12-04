import { describe, expect, it } from "vitest";
import { changedFields } from "./changed-fields";

const lindenhof = { id: "0b6f3a52-5d7e-4c1a-9a3e-7f2d6c1b8e01", name: "Lindenhof" };

const entry = {
  id: "7c2e9f14-3b6a-4d8e-a1f5-2e9c4b7d6a02",
  workDayId: "3e8a1c5f-9d2b-4f7e-b6a3-1c5e8f2d9b03",
  projectId: lindenhof.id,
  category: null,
  startedAt: "2026-12-01T06:00:00.000Z",
  endedAt: "2026-12-01T11:00:00.000Z",
};

const workDay = {
  id: "3e8a1c5f-9d2b-4f7e-b6a3-1c5e8f2d9b03",
  clockedInAt: "2026-11-30T06:00:00.000Z",
  clockedOutAt: "2026-11-30T14:30:00.000Z",
};

describe("changedFields", () => {
  it("R-4.8.2 shows only the fields an edit changed, with the old and the new value", () => {
    const edited = {
      ...entry,
      endedAt: "2026-12-01T12:00:00.000Z",
      projectId: null,
      category: "meeting",
    };

    expect(changedFields(entry, edited, [lindenhof])).toEqual([
      { field: "End", before: "Tue 1 Dec, 12:00", after: "Tue 1 Dec, 13:00" },
      { field: "Project or category", before: "Lindenhof", after: "Meeting" },
    ]);
  });

  it("R-4.8.2 shows every field of an added work day as new only", () => {
    expect(changedFields(null, workDay, [])).toEqual([
      { field: "Clock in", before: null, after: "Mon 30 Nov, 07:00" },
      { field: "Clock out", before: null, after: "Mon 30 Nov, 15:30" },
    ]);
  });

  it("R-4.8.2 shows every field of a deleted entry as old only", () => {
    expect(changedFields(entry, null, [lindenhof])).toEqual([
      { field: "Start", before: "Tue 1 Dec, 07:00", after: null },
      { field: "End", before: "Tue 1 Dec, 12:00", after: null },
      { field: "Project or category", before: "Lindenhof", after: null },
    ]);
  });

  it("R-4.8.7 shows an overtime correction as signed hours", () => {
    expect(changedFields(null, { minutes: -45 }, null)).toEqual([
      { field: "Correction", before: null, after: "-0:45 h" },
    ]);
  });

  it("R-4.8.2 shows a change of project even when both projects have no name to show", () => {
    const moved = { ...entry, projectId: "9d4b7e21-6c3f-4a8d-b2e5-8f1a3c6d9e04" };

    expect(changedFields(entry, moved, null)).toEqual([
      { field: "Project or category", before: "Project", after: "Project" },
    ]);
  });
});
