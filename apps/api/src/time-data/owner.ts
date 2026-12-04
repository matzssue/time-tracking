import type { User } from "@time-tracking/shared";
import { eq } from "drizzle-orm";
import { ensureAllowed } from "../authorization/ensure-allowed";
import { canReadUserData, hasOvertimeAccount, type Owner } from "../authorization/policies";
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

// O-14: an admin records no time and has no overtime account, so an admin looks like an unknown user.
export async function ensureCanReadTimeDataOf(
  tx: Transaction,
  actor: User,
  ownerId: string,
): Promise<void> {
  const owner = await ensureCanReadOwner(tx, actor, ownerId);
  if (!hasOvertimeAccount(owner)) {
    throw new DomainError("NOT_FOUND");
  }
}
