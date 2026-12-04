import type { User } from "@time-tracking/shared";
import { eq } from "drizzle-orm";
import { ensureAllowed } from "../authorization/ensure-allowed";
import { canReadUserData, type Owner } from "../authorization/policies";
import type { Transaction } from "../db/client";
import { users } from "../db/schema";
import { DomainError } from "../errors";

export async function ensureCanReadOwner(
  tx: Transaction,
  actor: User,
  ownerId: string,
): Promise<Owner> {
  const owner: Owner | undefined = await tx.query.users.findFirst({
    columns: { id: true, role: true, managerId: true },
    where: eq(users.id, ownerId),
  });
  if (owner === undefined) {
    throw new DomainError("NOT_FOUND");
  }
  ensureAllowed(canReadUserData(actor, owner));
  return owner;
}
