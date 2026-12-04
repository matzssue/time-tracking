import {
  rejectWeekRequestSchema,
  reopenWeekRequestSchema,
  submittedWeeksQuerySchema,
  submittedWeeksResponseSchema,
  timesheetWeekSchema,
  weekParamsSchema,
} from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Clock } from "../../clock";
import type { Database } from "../../db/client";
import {
  approveWeek,
  getTimesheetWeek,
  listSubmittedWeeks,
  rejectWeek,
  reopenApprovedWeek,
  reopenRejectedWeek,
  submitWeek,
} from "./service";

export function timesheetRoutes(db: Database, clock: Clock): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    const weekUrl = "/api/timesheets/:userId/:isoYear/:isoWeek";
    const weekRequest = { params: weekParamsSchema, response: { 200: timesheetWeekSchema } };

    app.get(
      "/api/timesheets",
      {
        schema: {
          querystring: submittedWeeksQuerySchema,
          response: { 200: submittedWeeksResponseSchema },
        },
      },
      (request) => listSubmittedWeeks(db, currentUserOf(request)),
    );

    app.get(weekUrl, { schema: weekRequest }, (request) =>
      getTimesheetWeek(db, clock, currentUserOf(request), request.params),
    );

    app.post(`${weekUrl}/submit`, { schema: weekRequest }, (request) =>
      submitWeek(db, clock, currentUserOf(request), request.params),
    );

    app.post(`${weekUrl}/approve`, { schema: weekRequest }, (request) =>
      approveWeek(db, clock, currentUserOf(request), request.params),
    );

    app.post(
      `${weekUrl}/reject`,
      { schema: { body: rejectWeekRequestSchema, ...weekRequest } },
      (request) => rejectWeek(db, clock, currentUserOf(request), request.params, request.body),
    );

    app.post(
      `${weekUrl}/reopen`,
      { schema: { body: reopenWeekRequestSchema, ...weekRequest } },
      (request) =>
        reopenApprovedWeek(db, clock, currentUserOf(request), request.params, request.body),
    );

    app.post(`${weekUrl}/reopen-rejected`, { schema: weekRequest }, (request) =>
      reopenRejectedWeek(db, clock, currentUserOf(request), request.params),
    );

    done();
  };
}
