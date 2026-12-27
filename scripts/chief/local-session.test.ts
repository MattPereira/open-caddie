import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { expect, it } from "vitest";

const SCRIPT = `${import.meta.dirname}/local-session.sh`;
const PAGE = `${import.meta.dirname}/../../docs/agents/local-session.md`;

const run = (orcaCommand: string) =>
  execFileSync("sh", [SCRIPT], {
    cwd: tmpdir(),
    encoding: "utf8",
    env: { ...process.env, ORCA_CLI_COMMAND: orcaCommand },
  });

it("prints the local session page in an Orca terminal, from any folder", () => {
  expect(run("orca")).toBe(readFileSync(PAGE, "utf8"));
});

it("prints nothing outside Orca", () => {
  expect(run("")).toBe("");
});
