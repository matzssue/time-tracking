import { describe, expect, it } from "vitest";
import { loadTestDatabaseUrl } from "./config";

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
