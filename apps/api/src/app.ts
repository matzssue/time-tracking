import fastifyCookie from "@fastify/cookie";
import Fastify, { type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import { loadCurrentUser } from "./auth/session";
import type { Clock } from "./clock";
import type { Database } from "./db/client";
import { handleError, handleNotFound } from "./errors";
import { auditLogRoutes } from "./modules/audit-log/routes";
import { exportRoutes } from "./modules/exports/routes";
import { healthRoutes } from "./modules/health/routes";
import { manualChangeRoutes } from "./modules/manual-changes/routes";
import { overtimeRoutes } from "./modules/overtime/routes";
import { projectRoutes } from "./modules/projects/routes";
import { sessionRoutes } from "./modules/session/routes";
import { teamRoutes } from "./modules/team/routes";
import { timeRecordingRoutes } from "./modules/time-recording/routes";
import { timesheetRoutes } from "./modules/timesheets/routes";

export type AppDependencies = {
  db: Database;
  clock: Clock;
  sessionSecret: string;
  secureCookies: boolean;
  logger?: boolean;
};

export function buildApp(dependencies: AppDependencies): FastifyInstance {
  const app = Fastify({ logger: dependencies.logger ?? false });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(handleNotFound);

  void app.register(fastifyCookie, { secret: dependencies.sessionSecret });
  app.decorateRequest("currentUser", null);
  app.addHook("onRequest", loadCurrentUser(dependencies.db));

  void app.register(healthRoutes(dependencies.db));
  void app.register(sessionRoutes(dependencies.db, dependencies.secureCookies));
  void app.register(projectRoutes(dependencies.db));
  void app.register(teamRoutes(dependencies.db));
  void app.register(timeRecordingRoutes(dependencies.db, dependencies.clock));
  void app.register(manualChangeRoutes(dependencies.db, dependencies.clock));
  void app.register(timesheetRoutes(dependencies.db, dependencies.clock));
  void app.register(overtimeRoutes(dependencies.db, dependencies.clock));
  void app.register(auditLogRoutes(dependencies.db));
  void app.register(exportRoutes(dependencies.db));

  return app;
}
