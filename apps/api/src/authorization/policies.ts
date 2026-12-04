import type { UserRole } from "@time-tracking/shared";

export type Actor = { id: string; role: UserRole };

export type Owner = { id: string; role: UserRole; managerId: string | null };

export type Access = "allow" | "forbidden" | "not_found";

function isManagerOf(actor: Actor, owner: Owner): boolean {
  return actor.role === "manager" && owner.managerId === actor.id;
}

function allowOnlyAdmin(actor: Actor): Access {
  if (actor.role !== "admin") return "forbidden";
  return "allow";
}

export function canRecordTime(actor: Actor): Access {
  if (actor.role === "admin") return "forbidden";
  return "allow";
}

export function canListTeam(actor: Actor): Access {
  if (actor.role === "employee") return "forbidden";
  return "allow";
}

export function canChangeTimeData(actor: Actor, ownerId: string): Access {
  if (canRecordTime(actor) === "forbidden") return "forbidden";
  if (actor.id === ownerId) return "allow";
  return "not_found";
}

export function canDecideWeek(actor: Actor, weekOwnerId: string): Access {
  if (actor.role === "employee") return "forbidden";
  if (actor.id === weekOwnerId) return "forbidden";
  return "allow";
}

export function canReopenApprovedWeek(actor: Actor): Access {
  return allowOnlyAdmin(actor);
}

export function canBookOvertimeCorrection(actor: Actor): Access {
  return allowOnlyAdmin(actor);
}

export function canExport(actor: Actor): Access {
  return allowOnlyAdmin(actor);
}

export function canReadFullAuditLog(actor: Actor): Access {
  return allowOnlyAdmin(actor);
}

export function canReadUserData(actor: Actor, owner: Owner): Access {
  if (actor.role === "admin") return "allow";
  if (actor.id === owner.id) return "allow";
  if (isManagerOf(actor, owner)) return "allow";
  return "not_found";
}

export function hasOvertimeAccount(owner: Owner): boolean {
  return owner.role !== "admin";
}
