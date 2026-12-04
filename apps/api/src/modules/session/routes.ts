import { loginRequestSchema, loginUsersResponseSchema, userSchema } from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf, endSession, startSession } from "../../auth/session";
import type { Database } from "../../db/client";
import { ensureUserExists, listLoginUsers } from "./service";

export function sessionRoutes(db: Database, secureCookies: boolean): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/auth/users",
      { config: { isPublic: true }, schema: { response: { 200: loginUsersResponseSchema } } },
      async () => listLoginUsers(db),
    );

    app.post(
      "/api/auth/login",
      { config: { isPublic: true }, schema: { body: loginRequestSchema } },
      async (request, reply) => {
        await ensureUserExists(db, request.body.userId);
        startSession(reply, request.body.userId, secureCookies);
        return reply.status(204).send();
      },
    );

    app.post("/api/auth/logout", async (_request, reply) => {
      endSession(reply);
      return reply.status(204).send();
    });

    app.get("/api/me", { schema: { response: { 200: userSchema } } }, (request) =>
      currentUserOf(request),
    );

    done();
  };
}
