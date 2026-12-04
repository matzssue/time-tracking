import { projectsResponseSchema } from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Database } from "../../db/client";
import { listMemberProjects } from "./service";

export function projectRoutes(db: Database): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get("/api/projects", { schema: { response: { 200: projectsResponseSchema } } }, (request) =>
      listMemberProjects(db, currentUserOf(request)),
    );
    done();
  };
}
