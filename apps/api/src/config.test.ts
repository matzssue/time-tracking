import { describe, expect, it } from "vitest";
import { loadConfig, loadTestDatabaseUrl } from "./config";

const DEVELOPMENT_URL = "postgres://user:secret@localhost:5433/time_tracking";
const TEST_URL = "postgres://user:secret@localhost:5433/time_tracking_test";

describe("loadTestDatabaseUrl", () => {
  it("returns a test database URL whose database name ends in _test", () => {
    const environment = { DATABASE_URL: DEVELOPMENT_URL, TEST_DATABASE_URL: TEST_URL };

    expect(loadTestDatabaseUrl(environment)).toBe(TEST_URL);
  });

  it("refuses a database whose name does not end in _test", () => {
    const environment = { TEST_DATABASE_URL: DEVELOPMENT_URL };

    expect(() => loadTestDatabaseUrl(environment)).toThrow(/ends in _test, not "time_tracking"/);
  });

  it("refuses the same URL as DATABASE_URL", () => {
    const environment = { DATABASE_URL: TEST_URL, TEST_DATABASE_URL: TEST_URL };

    expect(() => loadTestDatabaseUrl(environment)).toThrow(/must not be the same as DATABASE_URL/);
  });
});

describe("loadConfig", () => {
  const environment = {
    DATABASE_URL: DEVELOPMENT_URL,
    SESSION_SECRET: "a".repeat(32),
    API_PORT: "3000",
  };

  it("accepts a session secret of 32 characters", () => {
    expect(loadConfig(environment).sessionSecret).toBe("a".repeat(32));
  });

  it("turns on secure cookies only in production", () => {
    expect(loadConfig(environment).secureCookies).toBe(false);
    expect(loadConfig({ ...environment, NODE_ENV: "production" }).secureCookies).toBe(true);
  });

  it("refuses a session secret shorter than 32 characters", () => {
    const shortSecret = { ...environment, SESSION_SECRET: "a".repeat(31) };

    expect(() => loadConfig(shortSecret)).toThrow(/SESSION_SECRET/);
  });
});
