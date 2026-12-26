import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { retroCount, watchDeploy } from "./deployed";

const SHA = "0d9ec7d0000000000000000000000000000000aa";

function polling(...answers: (string[] | Error)[]) {
  return pollingFor(0, answers);
}

function pollingFor(secondsPerCheck: number, answers: (string[] | Error)[]) {
  let checks = 0;
  let sleeps = 0;
  let clock = 0;
  return {
    counts: () => ({ checks, sleeps }),
    deploy: {
      readStates: async () => {
        const answer = answers[Math.min(checks, answers.length - 1)];
        checks += 1;
        clock += secondsPerCheck * 1000;
        if (answer instanceof Error) throw answer;
        return answer;
      },
      sleep: async () => {
        sleeps += 1;
        clock += 10_000;
      },
      now: () => clock,
    },
  };
}

describe("watchDeploy", () => {
  it.each(["success", "failure", "error"])(
    "waits until the deployment ends in %s",
    async (state) => {
      const { deploy, counts } = polling(
        [],
        ["pending"],
        [state, "in_progress", "pending"],
      );
      expect(await watchDeploy(SHA, deploy)).toEqual({
        finished: true,
        line: `deploy ${SHA} ${state}`,
      });
      expect(counts()).toEqual({ checks: 3, sleeps: 2 });
    },
  );

  it("reads how a deployment ended after a newer one replaced it", async () => {
    const { deploy } = polling(["inactive", "success", "in_progress"]);
    expect((await watchDeploy(SHA, deploy)).line).toBe(`deploy ${SHA} success`);
  });

  it("keeps checking when GitHub fails once", async () => {
    const { deploy } = polling(new Error("HTTP 502"), ["success"]);
    expect((await watchDeploy(SHA, deploy)).line).toBe(`deploy ${SHA} success`);
  });

  it("gives up after 10 minutes, with the last thing it saw", async () => {
    const pending = polling(["in_progress"]);
    expect(await watchDeploy(SHA, pending.deploy)).toEqual({
      finished: false,
      line: `deploy ${SHA} not finished after 10 minutes: in_progress`,
    });
    expect(pending.counts()).toEqual({ checks: 61, sleeps: 60 });
    const none = polling([]);
    expect((await watchDeploy(SHA, none.deploy)).line).toMatch(
      /: no Production deployment$/,
    );
    const failing = polling(new Error("HTTP 502"));
    expect((await watchDeploy(SHA, failing.deploy)).line).toMatch(
      /: HTTP 502$/,
    );
  });

  it("gives up after 10 minutes of clock time when GitHub answers slowly", async () => {
    const slow = pollingFor(60, [["in_progress"]]);
    expect((await watchDeploy(SHA, slow.deploy)).finished).toBe(false);
    expect(slow.counts()).toEqual({ checks: 9, sleeps: 8 });
  });
});

describe("retroCount", () => {
  it("passes on the count, and what it left out", async () => {
    expect(
      await retroCount(async () => ({
        stdout:
          "7 Remote AFK runs waiting for a Retro, 2 clean.\nStart a Retro\n",
        stderr: "Warning: Langfuse can't be reached (Langfuse answered 503).\n",
      })),
    ).toBe(
      "7 Remote AFK runs waiting for a Retro, 2 clean.\nStart a Retro\nWarning: Langfuse can't be reached (Langfuse answered 503).",
    );
  });

  it("says why when the count fails", async () => {
    const failed = Object.assign(
      new Error("Command failed: pnpm retro:count"),
      {
        stderr: "gh api failed:\nHTTP 502\n",
      },
    );
    expect(await retroCount(() => Promise.reject(failed))).toBe(
      "Couldn't count the Remote AFK runs waiting for a Retro: gh api failed:\nHTTP 502",
    );
  });

  it.each([
    ["printed nothing", { stderr: " \n" }],
    ["never started", {}],
  ])(
    "falls back on the error's message when the count %s",
    async (_, extra) => {
      const failed = Object.assign(new Error("spawn pnpm ENOENT"), extra);
      expect(await retroCount(() => Promise.reject(failed))).toBe(
        "Couldn't count the Remote AFK runs waiting for a Retro: spawn pnpm ENOENT",
      );
    },
  );

  it("says so when the count takes too long", async () => {
    const killed = Object.assign(
      new Error("Command failed: pnpm retro:count"),
      {
        killed: true,
        stderr: "",
      },
    );
    expect(await retroCount(() => Promise.reject(killed))).toBe(
      "Couldn't count the Remote AFK runs waiting for a Retro: it took over 45 seconds",
    );
  });
});

const STRYKER_LEFT_OUT_AGENTS = !existsSync(
  new URL("../../.agents", import.meta.url),
);

describe("the commands, on a machine without the wiki", () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "chief-deployed-"));
    mkdirSync(join(home, "bin"));
    writeFileSync(
      join(home, "bin", "gh"),
      `#!/usr/bin/env node
const call = process.argv.slice(2).join(" ");
if (call.includes("/statuses")) console.log("success");
else if (call.includes("sha=${SHA}")) console.log("42");
else { console.error("Unexpected gh call: " + call); process.exitCode = 1; }
`,
      { mode: 0o755 },
    );
  });
  afterEach(() => rmSync(home, { recursive: true }));

  function run(script: string, ...args: string[]) {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [fileURLToPath(new URL(script, import.meta.url)), ...args],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          HOME: home,
          PATH: [join(home, "bin"), process.env.PATH].join(delimiter),
        },
      },
    );
    return { status, stdout, stderr };
  }

  const NO_COUNT =
    "Couldn't count the Remote AFK runs waiting for a Retro: No Retro pages at ";

  it.skipIf(STRYKER_LEFT_OUT_AGENTS)(
    "chief:deployed prints the deploy, then why there is no count",
    () => {
      const { status, stdout } = run("./deployed.ts", SHA);
      expect(stdout).toMatch(
        new RegExp(`^deploy ${SHA} success\\n${NO_COUNT}`),
      );
      expect(status).toBe(0);
    },
  );

  it.each([[[]], [["0d9ec7d"]], [[SHA, SHA]]])(
    "chief:deployed refuses %j, since GitHub matches only a full sha",
    (args) => {
      const { status, stderr } = run("./deployed.ts", ...args);
      expect(stderr).toBe("Usage: pnpm chief:deployed <full commit sha>\n");
      expect(status).toBe(1);
    },
  );
});
