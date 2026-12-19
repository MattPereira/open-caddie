import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPTS_WITH_USAGE_ERROR_ARGS: Array<[script: string, args: string[]]> = [
  ["prioritize/board.ts", []],
  ["retro-human/conversations.ts", ["a", "b"]],
  ["retro-remote-afk/pull.ts", ["--help"]],
  ["retro-remote-afk/runs.ts", ["--bogus"]],
];

describe("skill scripts run under plain node, so they use only erasable TypeScript and import no other .ts file", () => {
  it.each(SCRIPTS_WITH_USAGE_ERROR_ARGS)("%s loads under node", (script, args) => {
    const path = fileURLToPath(new URL(script, import.meta.url));
    const result = spawnSync(process.execPath, [path, ...args], {
      encoding: "utf8",
    });

    expect(result.stderr).not.toMatch(
      /SyntaxError|ERR_MODULE_NOT_FOUND|ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX|does not provide an export/,
    );
    expect(result.status).toBe(1);
  });
});
