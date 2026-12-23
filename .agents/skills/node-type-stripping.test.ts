import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPTS_WITH_USAGE_ERROR_ARGS: Array<
  [script: string, args: string[], usage: string]
> = [
  ["prioritize/board.ts", [], "Usage: board.ts read [--pretty]"],
  [
    "retro-human/conversations.ts",
    ["a", "b"],
    "Expected at most one date\n\nUsage: node .agents/skills/retro-human/conversations.ts",
  ],
  [
    "retro-remote-afk/pull.ts",
    ["--help"],
    "Usage: node .agents/skills/retro-remote-afk/pull.ts",
  ],
  [
    "retro-remote-afk/runs.ts",
    ["--bogus"],
    "runs.ts takes only --count, not --bogus.",
  ],
];

describe("skill scripts run under plain node, so they use only erasable TypeScript and import no other .ts file", () => {
  it.each(SCRIPTS_WITH_USAGE_ERROR_ARGS)(
    "%s loads under node and prints its usage error",
    (script, args, usage) => {
      const path = fileURLToPath(new URL(script, import.meta.url));
      const result = spawnSync(process.execPath, [path, ...args], {
        encoding: "utf8",
      });

      expect(result.stderr).toContain(usage);
      expect(result.status).toBe(1);
    },
  );
});
