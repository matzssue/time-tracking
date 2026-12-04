import { loadConfig } from "../config";
import { runMigrations } from "./migrate";

await runMigrations(loadConfig().databaseUrl);
console.log("Migrated the development database.");
