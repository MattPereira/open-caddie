import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { closingPulls, required, runGh } from "./expand-contract-github.ts";

export interface GuardGitHub {
  closingPulls(
    issue: number,
  ): Promise<{ number: number; state: "OPEN" | "CLOSED" | "MERGED" }[]>;
  comment(issue: number, body: string): Promise<void>;
}

export async function skipIfAlreadyBuilt(
  issue: number,
  runUrl: string,
  gh: GuardGitHub,
): Promise<number[]> {
  const pulls = await gh.closingPulls(issue);
  const open = pulls
    .filter((pull) => pull.state === "OPEN")
    .map((pull) => pull.number);
  if (open.length === 0) return [];
  const refs = open.map((pull) => `#${pull}`).join(", ");
  await gh.comment(
    issue,
    `Implementer run **skipped** — [logs](${runUrl}). Already open for this ticket: ${refs}. To build it again instead, close that first, then re-add \`agent:implement\`. <!-- factory:status -->`,
  );
  return open;
}

function cliGuardGitHub(repo: string): GuardGitHub {
  return {
    closingPulls: async (issue) => closingPulls(repo, issue),
    comment: async (issue, body) => {
      runGh("issue", "comment", `${issue}`, `--repo=${repo}`, `--body=${body}`);
    },
  };
}

async function main() {
  const env = process.env;
  const issue = Number(required(env.ISSUE_NUMBER, "ISSUE_NUMBER"));
  const open = await skipIfAlreadyBuilt(
    issue,
    required(env.RUN_URL, "RUN_URL"),
    cliGuardGitHub(required(env.GH_REPO, "GH_REPO")),
  );
  console.log(
    open.length > 0
      ? `::notice::#${issue} not built: open PR ${open.map((pull) => `#${pull}`).join(", ")}.`
      : `No open PR closes #${issue}. Building it.`,
  );
  appendFileSync(
    required(env.GITHUB_OUTPUT, "GITHUB_OUTPUT"),
    `open-pulls=${open.join(" ")}\n`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
