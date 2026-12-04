import type { User } from "@time-tracking/shared";
import { eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest, onRequestAsyncHookHandler } from "fastify";
import type { Database } from "../db/client";
import { users } from "../db/schema";
import { DomainError } from "../errors";

declare module "fastify" {
  interface FastifyContextConfig {
    isPublic?: boolean;
  }

  interface FastifyRequest {
    currentUser: User | null;
  }
}

const SESSION_COOKIE = "session";

export function startSession(reply: FastifyReply, userId: string): void {
  void reply.setCookie(SESSION_COOKIE, userId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    signed: true,
  });
}

export function endSession(reply: FastifyReply): void {
  void reply.clearCookie(SESSION_COOKIE, { path: "/" });
}

function readSessionUserId(request: FastifyRequest): string | undefined {
  const cookie = request.cookies[SESSION_COOKIE];
  if (cookie === undefined) {
    return undefined;
  }
  const unsigned = request.unsignCookie(cookie);
  return unsigned.valid ? unsigned.value : undefined;
}

async function findSessionUser(db: Database, request: FastifyRequest): Promise<User> {
  const userId = readSessionUserId(request);
  if (userId === undefined) {
    throw new DomainError("UNAUTHENTICATED");
  }
  const user = await db.query.users.findFirst({
    columns: { id: true, name: true, role: true, managerId: true },
    where: eq(users.id, userId),
  });
  if (user === undefined) {
    throw new DomainError("UNAUTHENTICATED");
  }
  return user;
}

export function loadCurrentUser(db: Database): onRequestAsyncHookHandler {
  return async (request) => {
    if (request.is404 || request.routeOptions.config.isPublic === true) {
      return;
    }
    request.currentUser = await findSessionUser(db, request);
  };
}

export function currentUserOf(request: FastifyRequest): User {
  if (request.currentUser === null) {
    throw new DomainError("UNAUTHENTICATED");
  }
  return request.currentUser;
}
