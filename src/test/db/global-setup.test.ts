import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TestProject } from "vitest/node";

import setup from "./global-setup";

function run(env: Record<string, string>) {
  return setup({
    config: {
      env: { TEST_DATABASE_RUN_ID: "11111111111111111111111111111111", ...env },
    },
  } as unknown as TestProject);
}

describe("integration project global setup", () => {
  beforeEach(() => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    return () => log.mockRestore();
  });

  it("refuses a non-local TEST_DATABASE_URL host, naming it", async () => {
    await expect(
      run({ TEST_DATABASE_URL: "postgres://u:p@db.example.com:5432/app" }),
    ).rejects.toThrow(/Refusing .*"db\.example\.com"/);
  });

  it("refuses a non-socket value in the local-socket env", async () => {
    await expect(
      run({
        TEST_DATABASE_URL: "postgres://u:p@localhost:5432/app",
        DATABASE_LOCAL_SOCKET: "db.example.com",
      }),
    ).rejects.toThrow(/Refusing .*"db\.example\.com"/);
  });
});
