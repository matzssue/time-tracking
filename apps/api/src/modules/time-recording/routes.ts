import { startTimerRequestSchema, todaySchema } from "@time-tracking/shared";
import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { currentUserOf } from "../../auth/session";
import type { Clock } from "../../clock";
import type { Database } from "../../db/client";
import {
  clockIn,
  clockOut,
  endBreak,
  getToday,
  startBreak,
  startTimer,
  stopTimer,
} from "./service";

export function timeRecordingRoutes(db: Database, clock: Clock): FastifyPluginCallbackZod {
  return (app, _options, done) => {
    const todayResponse = { response: { 200: todaySchema } };

    app.get("/api/today", { schema: todayResponse }, (request) =>
      getToday(db, clock, currentUserOf(request)),
    );

    app.post("/api/work-days/clock-in", { schema: todayResponse }, (request) =>
      clockIn(db, clock, currentUserOf(request)),
    );

    app.post("/api/work-days/clock-out", { schema: todayResponse }, (request) =>
      clockOut(db, clock, currentUserOf(request)),
    );

    app.post(
      "/api/timer/start",
      { schema: { body: startTimerRequestSchema, ...todayResponse } },
      (request) => startTimer(db, clock, currentUserOf(request), request.body),
    );

    app.post("/api/timer/stop", { schema: todayResponse }, (request) =>
      stopTimer(db, clock, currentUserOf(request)),
    );

    app.post("/api/breaks/start", { schema: todayResponse }, (request) =>
      startBreak(db, clock, currentUserOf(request)),
    );

    app.post("/api/breaks/end", { schema: todayResponse }, (request) =>
      endBreak(db, clock, currentUserOf(request)),
    );

    done();
  };
}
