import type { AuditRecord, Project } from "@time-tracking/shared";
import { asc, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaction } from "../db/client";
import { projects } from "../db/schema";

// Audit values are database JSON, so they are unknown until parsed. Only entries have a project.
const projectReferenceSchema = z.object({ projectId: z.uuid() });

function projectIdOf(value: unknown): string[] {
  const parsed = projectReferenceSchema.safeParse(value);
  return parsed.success ? [parsed.data.projectId] : [];
}

export function projectIdsOfAuditRecords(records: readonly AuditRecord[]): string[] {
  return records.flatMap((record) => [
    ...projectIdOf(record.oldValue),
    ...projectIdOf(record.newValue),
  ]);
}

// Names come from the projects table, not from the viewer's memberships, so a manager or an
// admin sees the names of projects they are not a member of.
export async function loadProjectsByIds(
  db: Database | Transaction,
  projectIds: readonly string[],
): Promise<Project[]> {
  const uniqueIds = [...new Set(projectIds)];
  if (uniqueIds.length === 0) {
    return [];
  }
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(inArray(projects.id, uniqueIds))
    .orderBy(asc(projects.name));
}
