import {
  breakChangeRequestSchema,
  breakSchema,
  deleteRequestSchema,
  recordParamsSchema,
  timeEntryChangeRequestSchema,
  timeEntrySchema,
  workDayChangeRequestSchema,
  workDaySchema,
} from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Clock } from "../../clock";
import type { Database } from "../../db/client";
import {
  createBreak,
  createTimeEntry,
  createWorkDay,
  deleteBreak,
  deleteTimeEntry,
  deleteWorkDay,
  updateBreak,
  updateTimeEntry,
  updateWorkDay,
} from "./service";

export function manualChangeRoutes(db: Database, clock: Clock): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    const deleteSchema = { params: recordParamsSchema, body: deleteRequestSchema };

    app.post(
      "/api/work-days",
      { schema: { body: workDayChangeRequestSchema, response: { 201: workDaySchema } } },
      async (request, reply) => {
        const workDay = await createWorkDay(db, clock, currentUserOf(request), request.body);
        return reply.status(201).send(workDay);
      },
    );

    app.patch(
      "/api/work-days/:id",
      {
        schema: {
          params: recordParamsSchema,
          body: workDayChangeRequestSchema,
          response: { 200: workDaySchema },
        },
      },
      (request) =>
        updateWorkDay(db, clock, currentUserOf(request), request.params.id, request.body),
    );

    app.delete("/api/work-days/:id", { schema: deleteSchema }, async (request, reply) => {
      await deleteWorkDay(
        db,
        clock,
        currentUserOf(request),
        request.params.id,
        request.body.reason,
      );
      return reply.status(204).send();
    });

    app.post(
      "/api/breaks",
      { schema: { body: breakChangeRequestSchema, response: { 201: breakSchema } } },
      async (request, reply) => {
        const breakRecord = await createBreak(db, clock, currentUserOf(request), request.body);
        return reply.status(201).send(breakRecord);
      },
    );

    app.patch(
      "/api/breaks/:id",
      {
        schema: {
          params: recordParamsSchema,
          body: breakChangeRequestSchema,
          response: { 200: breakSchema },
        },
      },
      (request) => updateBreak(db, clock, currentUserOf(request), request.params.id, request.body),
    );

    app.delete("/api/breaks/:id", { schema: deleteSchema }, async (request, reply) => {
      await deleteBreak(db, clock, currentUserOf(request), request.params.id, request.body.reason);
      return reply.status(204).send();
    });

    app.post(
      "/api/time-entries",
      { schema: { body: timeEntryChangeRequestSchema, response: { 201: timeEntrySchema } } },
      async (request, reply) => {
        const entry = await createTimeEntry(db, clock, currentUserOf(request), request.body);
        return reply.status(201).send(entry);
      },
    );

    app.patch(
      "/api/time-entries/:id",
      {
        schema: {
          params: recordParamsSchema,
          body: timeEntryChangeRequestSchema,
          response: { 200: timeEntrySchema },
        },
      },
      (request) =>
        updateTimeEntry(db, clock, currentUserOf(request), request.params.id, request.body),
    );

    app.delete("/api/time-entries/:id", { schema: deleteSchema }, async (request, reply) => {
      await deleteTimeEntry(
        db,
        clock,
        currentUserOf(request),
        request.params.id,
        request.body.reason,
      );
      return reply.status(204).send();
    });

    done();
  };
}
