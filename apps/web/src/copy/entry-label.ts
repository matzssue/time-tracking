import type { EntryCategory, Project } from "@time-tracking/shared";

export const categoryLabels: Record<EntryCategory, string> = {
  general: "General",
  meeting: "Meeting",
};

type EntryTarget = { projectId: string | null; category: EntryCategory | null };

// `projects` is null while the list is loading or could not be loaded.
export function entryLabel(target: EntryTarget, projects: readonly Project[] | null): string {
  if (target.category !== null) {
    return categoryLabels[target.category];
  }
  if (projects === null) {
    return "Project";
  }
  const project = projects.find((candidate) => candidate.id === target.projectId);
  return project?.name ?? "Former project";
}
