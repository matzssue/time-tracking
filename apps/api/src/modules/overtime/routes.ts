import {
  overtimeAccountSchema,
  overtimeCorrectionRequestSchema,
  overtimeCorrectionSchema,
  overtimeParamsSchema,
} from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Clock } from "../../clock";
import type { Database } from "../../db/client";
import { bookOvertimeCorrection, getOvertimeAccount } from "./service";

export function overtimeRoutes(db: Database, clock: Clock): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    app.get(
      "/api/overtime/:userId",
      { schema: { params: overtimeParamsSchema, response: { 200: overtimeAccountSchema } } },
      (request) => getOvertimeAccount(db, currentUserOf(request), request.params.userId),
    );

    app.post(
      "/api/overtime/:userId/corrections",
      {
        schema: {
          params: overtimeParamsSchema,
          body: overtimeCorrectionRequestSchema,
          response: { 201: overtimeCorrectionSchema },
        },
      },
      async (request, reply) => {
        const correction = await bookOvertimeCorrection(
          db,
          clock,
          currentUserOf(request),
          request.params.userId,
          request.body,
        );
        return reply.status(201).send(correction);
      },
    );

    done();
  };
}
