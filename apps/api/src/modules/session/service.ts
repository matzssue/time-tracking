import type { LoginUser } from "@time-tracking/shared";
import { asc, eq } from "drizzle-orm";
import type { Database } from "../../db/client";
import { users } from "../../db/schema";
import { DomainError } from "../../errors";

export async function listLoginUsers(db: Database): Promise<LoginUser[]> {
  return db
    .select({ id: users.id, name: users.name, role: users.role })
    .from(users)
    .orderBy(asc(users.name));
}

export async function ensureUserExists(db: Database, userId: string): Promise<void> {
  const user = await db.query.users.findFirst({
    columns: { id: true },
    where: eq(users.id, userId),
  });
  if (user === undefined) {
    throw new DomainError("NOT_FOUND");
  }
}
