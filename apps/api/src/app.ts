import Fastify, { type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import type { Clock } from "./clock";
import type { Database } from "./db/client";
import { handleError, handleNotFound } from "./errors";
import { healthRoutes } from "./modules/health/routes";

export type AppDependencies = {
  db: Database;
  clock: Clock;
  logger?: boolean;
};

export function buildApp(dependencies: AppDependencies): FastifyInstance {
  const app = Fastify({ logger: dependencies.logger ?? false });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(handleNotFound);

  void app.register(healthRoutes(dependencies.db));

  return app;
}
