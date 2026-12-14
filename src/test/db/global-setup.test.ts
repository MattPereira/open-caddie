import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TestProject } from "vitest/node";

import { parseTestRunId } from "@/db/test-run-log";

import setup from "./global-setup";

const runId = "11111111111111111111111111111111";

function run(env: Record<string, string>) {
  return setup({
    config: {
      env: { TEST_DATABASE_RUN_ID: runId, ...env },
    },
  } as unknown as TestProject);
}

describe("integration project global setup", () => {
  beforeEach(() => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    return () => log.mockRestore();
  });

  it("logs the run id where check-deploy-safe reads it", async () => {
    await run({
      TEST_DATABASE_URL: "postgres://u:p@db.example.com:5432/app",
    }).catch(() => {});
    const ids = vi
      .mocked(console.log)
      .mock.calls.map(([line]) => parseTestRunId(String(line)));
    expect(ids).toContain(runId);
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
