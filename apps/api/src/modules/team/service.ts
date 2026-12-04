import type { User } from "@time-tracking/shared";
import { asc, eq, inArray } from "drizzle-orm";
import { canListTeam } from "../../authorization/policies";
import type { Database } from "../../db/client";
import { users } from "../../db/schema";
import { DomainError } from "../../errors";

export async function listTeam(db: Database, actor: User): Promise<User[]> {
  if (canListTeam(actor) === "forbidden") {
    throw new DomainError("FORBIDDEN");
  }
  const visibleUsers =
    actor.role === "admin"
      ? inArray(users.role, ["employee", "manager"])
      : eq(users.managerId, actor.id);

  return db
    .select({ id: users.id, name: users.name, role: users.role, managerId: users.managerId })
    .from(users)
    .where(visibleUsers)
    .orderBy(asc(users.name));
}
