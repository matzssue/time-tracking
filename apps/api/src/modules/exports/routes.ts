import { approvedHoursQuerySchema } from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Database } from "../../db/client";
import { exportApprovedHours } from "./service";

export function exportRoutes(db: Database): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/exports/approved-hours.csv",
      { schema: { querystring: approvedHoursQuerySchema } },
      async (request, reply) => {
        const csv = await exportApprovedHours(db, currentUserOf(request), request.query);
        return reply
          .type("text/csv; charset=utf-8")
          .header(
            "content-disposition",
            `attachment; filename="approved-hours-${request.query.month}.csv"`,
          )
          .send(csv);
      },
    );

    done();
  };
}
