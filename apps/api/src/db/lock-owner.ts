import { eq } from "drizzle-orm";
import { DomainError } from "../errors";
import type { Transaction } from "./client";
import { users } from "./schema";

// "for no key update" and not "for update": inserts that reference the user take "for key share"
// on this row, and "for update" would block them.
export async function lockOwner(tx: Transaction, ownerId: string): Promise<void> {
  const [owner] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, ownerId))
    .for("no key update");

  if (owner === undefined) {
    throw new DomainError("NOT_FOUND");
  }
}
