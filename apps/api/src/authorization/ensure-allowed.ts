import { DomainError } from "../errors";
import type { Access } from "./policies";

export function ensureAllowed(access: Access): void {
  if (access === "forbidden") {
    throw new DomainError("FORBIDDEN");
  }
  if (access === "not_found") {
    throw new DomainError("NOT_FOUND");
  }
}
