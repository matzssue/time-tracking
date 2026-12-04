import {
  auditLogQuerySchema,
  auditLogResponseSchema,
  userHistoryParamsSchema,
  userHistoryResponseSchema,
} from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Database } from "../../db/client";
import { listAuditLog, listUserHistory } from "./service";

export function auditLogRoutes(db: Database): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/audit-log",
      { schema: { querystring: auditLogQuerySchema, response: { 200: auditLogResponseSchema } } },
      (request) => listAuditLog(db, currentUserOf(request), request.query),
    );

    app.get(
      "/api/users/:userId/history",
      {
        schema: {
          params: userHistoryParamsSchema,
          querystring: auditLogQuerySchema,
          response: { 200: userHistoryResponseSchema },
        },
      },
      (request) =>
        listUserHistory(db, currentUserOf(request), request.params.userId, request.query),
    );

    done();
  };
}
