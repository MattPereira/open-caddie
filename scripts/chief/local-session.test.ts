import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

const SCRIPT = `${import.meta.dirname}/local-session.sh`;
const PAGE = readFileSync(
  `${import.meta.dirname}/../../docs/agents/local-session.md`,
  "utf8",
);
const CHIEF = "term_chief";

function repoWhereTheChiefIs(terminal: string) {
  const folder = mkdtempSync(join(tmpdir(), "local-session-"));
  execFileSync("git", ["init", "-q"], { cwd: folder });
  writeFileSync(
    join(folder, ".git", "chief-of-staff.json"),
    JSON.stringify({ terminal, run: "run_1" }, null, 2),
  );
  return folder;
}

const run = ({
  orcaCommand = "orca",
  terminal = CHIEF,
  source = "compact",
  cwd = repoWhereTheChiefIs(CHIEF),
} = {}) =>
  execFileSync("sh", [SCRIPT], {
    cwd,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart", source }),
    env: {
      ...process.env,
      ORCA_CLI_COMMAND: orcaCommand,
      ORCA_TERMINAL_HANDLE: terminal,
    },
  });

it("prints the local session page in an Orca terminal, from any folder", () => {
  expect(run({ cwd: tmpdir() })).toBe(PAGE);
});

it("prints nothing outside Orca", () => {
  expect(run({ orcaCommand: "" })).toBe("");
});

it("tells the Chief of Staff's session to read its doc again after a compaction", () => {
  const printed = run();

  expect(printed.startsWith(PAGE)).toBe(true);
  expect(printed.slice(PAGE.length)).toContain(
    "read `docs/agents/chief-of-staff/README.md` again",
  );
});

it("tells only the Chief of Staff's session", () => {
  expect(run({ terminal: "term_worker" })).toBe(PAGE);
});

it("tells it only after a compaction", () => {
  expect(run({ source: "startup" })).toBe(PAGE);
});
