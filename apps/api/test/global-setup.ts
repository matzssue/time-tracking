import { loadTestDatabaseUrl } from "../src/config";
import { runMigrations } from "../src/db/migrate";

export async function setup(): Promise<void> {
  await runMigrations(loadTestDatabaseUrl());
}
