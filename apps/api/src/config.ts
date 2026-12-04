import { z } from "zod";

const configSchema = z.object({
  DATABASE_URL: z.url(),
  SESSION_SECRET: z.string().min(32),
  API_PORT: z.coerce.number().int().min(1).max(65535),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const testConfigSchema = z.object({
  TEST_DATABASE_URL: z.url(),
  DATABASE_URL: z.url().optional(),
});

export type Config = {
  databaseUrl: string;
  sessionSecret: string;
  apiPort: number;
  secureCookies: boolean;
};

function parseEnvironment<Schema extends z.ZodType>(
  schema: Schema,
  environment: NodeJS.ProcessEnv,
): z.infer<Schema> {
  const result = schema.safeParse(environment);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables. Copy .env.example to .env and fill it in.\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): Config {
  const parsed = parseEnvironment(configSchema, environment);
  return {
    databaseUrl: parsed.DATABASE_URL,
    sessionSecret: parsed.SESSION_SECRET,
    apiPort: parsed.API_PORT,
    secureCookies: parsed.NODE_ENV === "production",
  };
}

export function loadTestDatabaseUrl(environment: NodeJS.ProcessEnv = process.env): string {
  const { TEST_DATABASE_URL, DATABASE_URL } = parseEnvironment(testConfigSchema, environment);

  if (TEST_DATABASE_URL === DATABASE_URL) {
    throw new Error(
      "TEST_DATABASE_URL must not be the same as DATABASE_URL. Tests empty its tables.",
    );
  }

  const databaseName = decodeURIComponent(new URL(TEST_DATABASE_URL).pathname.slice(1));
  if (!databaseName.endsWith("_test")) {
    throw new Error(
      `TEST_DATABASE_URL must point to a database whose name ends in _test, not "${databaseName}". Tests empty its tables.`,
    );
  }

  return TEST_DATABASE_URL;
}
