import { buildApp } from "./app";
import { systemClock } from "./clock";
import { loadConfig } from "./config";
import { createDatabase } from "./db/client";

const config = loadConfig();
const db = createDatabase(config.databaseUrl);
const app = buildApp({
  db,
  clock: systemClock,
  sessionSecret: config.sessionSecret,
  secureCookies: config.secureCookies,
  logger: true,
});

async function shutDown(): Promise<void> {
  await app.close();
  await db.$client.end();
}

process.once("SIGINT", () => void shutDown());
process.once("SIGTERM", () => void shutDown());

await app.listen({ port: config.apiPort });
