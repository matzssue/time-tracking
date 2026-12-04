import { teamResponseSchema } from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Database } from "../../db/client";
import { listTeam } from "./service";

export function teamRoutes(db: Database): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get("/api/team", { schema: { response: { 200: teamResponseSchema } } }, (request) =>
      listTeam(db, currentUserOf(request)),
    );
    done();
  };
}
