import type { Project, User } from "@time-tracking/shared";
import { asc, eq } from "drizzle-orm";
import { canRecordTime } from "../../authorization/policies";
import type { Database } from "../../db/client";
import { projectMembers, projects } from "../../db/schema";
import { DomainError } from "../../errors";

export async function listMemberProjects(db: Database, actor: User): Promise<Project[]> {
  if (canRecordTime(actor) === "forbidden") {
    throw new DomainError("FORBIDDEN");
  }
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .innerJoin(projectMembers, eq(projectMembers.projectId, projects.id))
    .where(eq(projectMembers.userId, actor.id))
    .orderBy(asc(projects.name));
}
