import { and, eq } from "drizzle-orm";
import type { Transaction } from "../db/client";
import { projectMembers } from "../db/schema";
import { DomainError } from "../errors";

export async function ensureProjectMember(
  tx: Transaction,
  userId: string,
  projectId: string,
): Promise<void> {
  const membership = await tx.query.projectMembers.findFirst({
    where: and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)),
  });
  if (membership === undefined) {
    throw new DomainError("NOT_FOUND");
  }
}
