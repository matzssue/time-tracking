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
const SESSION_COOKIE_PATH = "/";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function startSession(reply: FastifyReply, userId: string, secure: boolean): void {
  void reply.setCookie(SESSION_COOKIE, userId, {
    path: SESSION_COOKIE_PATH,
    httpOnly: true,
    sameSite: "lax",
    secure,
    signed: true,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function endSession(reply: FastifyReply): void {
  void reply.clearCookie(SESSION_COOKIE, { path: SESSION_COOKIE_PATH });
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
