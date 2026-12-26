import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const HANG = 'sleep 300 & echo $! >> "$CHROMIUM_INSTALL_DIR/sleeps"; wait';
const FIRST_RUN = '[ "$(wc -l < "$CHROMIUM_INSTALL_DIR/runs")" -eq 1 ]';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "chromium-install-"));
  mkdirSync(join(dir, "bin"));
  stub("sudo", 'case "$1" in kill) exec "$@" ;; esac');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function stub(command: string, body: string) {
  const path = join(dir, "bin", command);
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
}

function installAndWait(install: string, limitSeconds = 20) {
  stub("pnpm", `echo run >> "$CHROMIUM_INSTALL_DIR/runs"\n${install}`);
  const env = {
    ...process.env,
    PATH: `${join(dir, "bin")}:${process.env.PATH}`,
    CHROMIUM_INSTALL_DIR: dir,
    CHROMIUM_INSTALL_LIMIT_SECONDS: String(limitSeconds),
  };
  spawnSync(join(import.meta.dirname, "chromium-install-start.sh"), {
    env,
    stdio: "ignore",
  });
  const { status, stdout } = spawnSync(
    join(import.meta.dirname, "chromium-install-wait.sh"),
    { env, encoding: "utf8" },
  );
  return { status, stdout, runs: lines("runs").length };
}

function lines(file: string) {
  return readFileSync(join(dir, file), "utf8").trim().split("\n");
}

function isRunning(pid: string) {
  const { stdout } = spawnSync("ps", ["-o", "stat=", "-p", pid], {
    encoding: "utf8",
  });
  return stdout.trim() !== "" && !stdout.trim().startsWith("Z");
}

describe("chromium install", { timeout: 30_000 }, () => {
  it("prints the log and passes when the install succeeds", () => {
    const result = installAndWait("echo installed");

    expect(result).toEqual({ status: 0, stdout: "installed\n", runs: 1 });
  });

  it("fails with the install's own status, without a retry", () => {
    const result = installAndWait("echo broken; exit 7");

    expect(result).toMatchObject({ status: 7, runs: 1 });
    expect(result.stdout).toBe(
      "broken\n::error::Chromium install failed with exit status 7\n",
    );
  });

  it("kills a hung install and recovers on the retry", () => {
    const result = installAndWait(
      `if ${FIRST_RUN}; then echo Get:1; ${HANG}; fi; echo installed`,
      2,
    );

    expect(result).toMatchObject({ status: 0, runs: 2 });
    expect(result.stdout).toBe(
      "Get:1\n::warning::Chromium install hung for 2s at: system packages (apt). Retrying once.\ninstalled\n",
    );
    expect(lines("sleeps").filter(isRunning)).toEqual([]);
  });

  it("fails and names the stage when the retry hangs too", () => {
    const result = installAndWait(`echo "Downloading Chrome"; ${HANG}`, 2);

    expect(result).toMatchObject({ status: 1, runs: 2 });
    expect(result.stdout).toContain(
      "Downloading Chrome\n::error::Chromium install hung again for 2s at: browser download\n",
    );
    expect(lines("sleeps")).toHaveLength(2);
    expect(lines("sleeps").filter(isRunning)).toEqual([]);
  });
});
