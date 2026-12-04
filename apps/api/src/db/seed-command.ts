import { systemClock } from "../clock";
import { loadConfig } from "../config";
import { createDatabase } from "./client";
import { printSeedSummary, seedDemoData } from "./seed";

if (process.env.NODE_ENV === "production") {
  throw new Error("The demo seed empties every table, so it never runs in production.");
}

const db = createDatabase(loadConfig().databaseUrl);
try {
  await seedDemoData(db, systemClock.now());
  await printSeedSummary(db);
} finally {
  await db.$client.end();
}
