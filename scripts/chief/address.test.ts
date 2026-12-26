import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type OrcaReply, recordChief, tellChief } from "./address";

const CHIEF = "term_f2ba77a9";
const MESSAGE = { subject: "Done: PR #857", body: "Link, and what changed." };

let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "chief-address-"));
  file = join(folder, "chief-of-staff.json");
});
afterEach(() => rmSync(folder, { recursive: true }));

function fakeOrca(replies: Record<string, OrcaReply>) {
  const calls: string[][] = [];
  return {
    calls,
    orca: async (...args: string[]) => {
      calls.push(args);
      const reply = replies[args.slice(0, 2).join(" ")];
      if (!reply) throw new Error(`Unexpected Orca call: ${args.join(" ")}`);
      return reply;
    },
  };
}

const showing = (terminal: object): OrcaReply => ({
  ok: true,
  result: { terminal },
});
const failing = (code: string): OrcaReply => ({
  ok: false,
  error: { code, message: code },
});
const onRun = (runId: string | null) => ({
  "orchestration run-current": { ok: true, result: { runId } } as OrcaReply,
});

const LIVE = showing({ connected: true, agentIdentity: "claude" });
const SENT: OrcaReply = { ok: true, result: {} };

describe("tellChief", () => {
  it("sends merge_ready mail to the terminal the chief recorded", async () => {
    await recordChief(file, CHIEF, fakeOrca(onRun("run_1")).orca);
    const { orca, calls } = fakeOrca({
      "terminal show": LIVE,
      "orchestration send": SENT,
    });
    await tellChief(file, MESSAGE, orca);
    expect(calls.at(-1)).toEqual([
      "orchestration",
      "send",
      "--to",
      CHIEF,
      "--type",
      "merge_ready",
      "--subject",
      MESSAGE.subject,
      "--body",
      MESSAGE.body,
    ]);
  });

  const notRunning = (reason: string) =>
    new RegExp(`^No Chief of Staff is running: ${reason}\\..*Tell the human`);
  const GONE = `its terminal ${CHIEF} is gone`;
  const ENDED = `its session in ${CHIEF} has ended`;

  it("says no chief is running when none has recorded a terminal", async () => {
    const { orca } = fakeOrca({});
    await expect(tellChief(file, MESSAGE, orca)).rejects.toThrow(
      notRunning("none has recorded its terminal"),
    );
  });

  it.each([
    [
      "Orca no longer knows the terminal",
      failing("terminal_handle_stale"),
      GONE,
    ],
    [
      "the terminal is closed",
      showing({ connected: false, agentIdentity: "claude" }),
      ENDED,
    ],
    ["the chief quit to its shell", showing({ connected: true }), ENDED],
  ])(
    "says no chief is running and sends nothing when %s",
    async (_, shown, reason) => {
      await recordChief(file, CHIEF, fakeOrca(onRun(null)).orca);
      const { orca, calls } = fakeOrca({ "terminal show": shown });
      await expect(tellChief(file, MESSAGE, orca)).rejects.toThrow(
        notRunning(reason),
      );
      expect(calls).toEqual([["terminal", "show", "--terminal", CHIEF]]);
    },
  );

  it("says no chief is running when its terminal closes before the send", async () => {
    await recordChief(file, CHIEF, fakeOrca(onRun(null)).orca);
    const { orca } = fakeOrca({
      "terminal show": LIVE,
      "orchestration send": failing("terminal_not_found"),
    });
    await expect(tellChief(file, MESSAGE, orca)).rejects.toThrow(
      notRunning(GONE),
    );
  });

  it.each(["terminal show", "orchestration send"])(
    "reports Orca's own error when `%s` fails for another reason",
    async (command) => {
      await recordChief(file, CHIEF, fakeOrca(onRun(null)).orca);
      const { orca } = fakeOrca({
        "terminal show": LIVE,
        "orchestration send": SENT,
        [command]: failing("runtime_unavailable"),
      });
      await expect(tellChief(file, MESSAGE, orca)).rejects.toThrow(
        /^Orca failed: runtime_unavailable.*Tell the human/,
      );
    },
  );
});

describe("recordChief", () => {
  const recorded = () => JSON.parse(readFileSync(file, "utf8")) as unknown;

  it.each(["run_1", null])(
    "records the terminal and its Run %s",
    async (run) => {
      await recordChief(file, CHIEF, fakeOrca(onRun(run)).orca);
      expect(recorded()).toEqual({ terminal: CHIEF, run });
    },
  );

  it("replaces an earlier chief", async () => {
    await recordChief(file, "term_earlier", fakeOrca(onRun("run_1")).orca);
    await recordChief(file, CHIEF, fakeOrca(onRun(null)).orca);
    expect(recorded()).toEqual({ terminal: CHIEF, run: null });
  });

  it("still records the terminal when Orca can't name the Run", async () => {
    const { orca } = fakeOrca({
      "orchestration run-current": failing("runtime_unavailable"),
    });
    await recordChief(file, CHIEF, orca);
    expect(recorded()).toEqual({ terminal: CHIEF, run: null });
  });
});

describe("the command", () => {
  const withoutGitHookEnv = { ...process.env };
  for (const name of Object.keys(withoutGitHookEnv))
    if (name.startsWith("GIT_")) delete withoutGitHookEnv[name];
  const script = fileURLToPath(new URL("./address.ts", import.meta.url));

  function run(terminals: string[], ...args: string[]) {
    const orca = join(folder, "orca.cjs");
    writeFileSync(
      orca,
      `#!/usr/bin/env node
const [group, command, flag, handle] = process.argv.slice(2);
const terminal = { connected: true, agentIdentity: "claude" };
const gone = group === "terminal" && !${JSON.stringify(terminals)}.includes(handle);
const error = { code: "terminal_handle_stale", message: "terminal_handle_stale" };
console.log(JSON.stringify(gone ? { ok: false, error } : { ok: true, result: { runId: null, terminal } }));
process.exitCode = gone ? 1 : 0;
`,
      { mode: 0o755 },
    );
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [script, ...args],
      {
        cwd: join(folder, "worktree"),
        encoding: "utf8",
        env: {
          ...withoutGitHookEnv,
          ORCA_CLI_COMMAND: orca,
          ORCA_TERMINAL_HANDLE: CHIEF,
        },
      },
    );
    return { status, output: stdout + stderr };
  }

  const tell = ["tell", "--subject", MESSAGE.subject, "--body", MESSAGE.body];

  beforeEach(() => {
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", folder, ...args], {
        stdio: "ignore",
        env: withoutGitHookEnv,
      });
    git("init");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "--allow-empty",
      "--no-verify",
      "-m",
      "Start",
    );
    git("worktree", "add", "worktree");
  });

  it("records the chief where every worktree can read it, then sends to it", () => {
    expect(run([CHIEF], "here")).toEqual({
      status: 0,
      output: expect.stringContaining(CHIEF),
    });
    expect(
      JSON.parse(
        readFileSync(join(folder, ".git", "chief-of-staff.json"), "utf8"),
      ),
    ).toEqual({ terminal: CHIEF, run: null });
    expect(run([CHIEF], ...tell)).toEqual({
      status: 0,
      output: "Sent to the Chief of Staff.\n",
    });
  });

  it("exits non-zero when no chief is running", () => {
    expect(run([CHIEF], ...tell)).toEqual({
      status: 1,
      output: expect.stringMatching(/^No Chief of Staff is running/),
    });
    run([CHIEF], "here");
    expect(run([], ...tell)).toEqual({
      status: 1,
      output: expect.stringMatching(/^No Chief of Staff is running/),
    });
  });

  it("prints its usage when the message has no body", () => {
    expect(run([CHIEF], "tell", "--subject", MESSAGE.subject)).toEqual({
      status: 1,
      output: expect.stringMatching(/^Usage: pnpm chief:here/),
    });
  });
});
