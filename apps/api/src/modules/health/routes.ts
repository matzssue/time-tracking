import { healthResponseSchema } from "@time-tracking/shared";
import { sql } from "drizzle-orm";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import type { Database } from "../../db/client";

export function healthRoutes(db: Database): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/health",
      { config: { isPublic: true }, schema: { response: { 200: healthResponseSchema } } },
      async () => {
        await db.execute(sql`select 1`);
        return { status: "ok" as const };
      },
    );
    done();
  };
}
