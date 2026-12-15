import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface ProvenancedRun {
  serverUrl: string;
  repository: string;
  runId: string;
  attempt: string;
  job: string;
  closes: string;
  spec: string;
  langfuseHost: string;
  langfuseProjectId: string;
}

export function provenanceBlock(run: ProvenancedRun): string {
  const runUrl = `${run.serverUrl}/${run.repository}/actions/runs/${run.runId}/attempts/${run.attempt}`;
  const session = `run-${run.runId}-${run.attempt}-${run.job}`;
  const host = run.langfuseHost.replace(/\/+$/, "");
  const cells: [string, string][] = [
    ["Issue", run.closes && `Closes #${run.closes}`],
    ["Author", `[Remote AFK](${runUrl})`],
    ["Spec", run.spec && `#${run.spec}`],
    [
      "Trace",
      host &&
        run.langfuseProjectId &&
        `[Langfuse](${host}/project/${run.langfuseProjectId}/sessions/${session})`,
    ],
  ];
  const present = cells.filter(([, value]) => value);
  const row = (values: string[]) => `| ${values.join(" | ")} |`;
  return [
    row(present.map(([field]) => field)),
    row(present.map(() => "---")),
    row(present.map(([, value]) => value)),
  ].join("\n");
}

function main() {
  const env = process.env;
  const block = provenanceBlock({
    serverUrl: env.GITHUB_SERVER_URL ?? "",
    repository: env.GITHUB_REPOSITORY ?? "",
    runId: env.GITHUB_RUN_ID ?? "",
    attempt: env.GITHUB_RUN_ATTEMPT ?? "",
    job: env.GITHUB_JOB ?? "",
    closes: env.CLOSES ?? "",
    spec: env.SPEC ?? "",
    langfuseHost: env.LANGFUSE_HOST ?? "",
    langfuseProjectId: env.LANGFUSE_PROJECT_ID ?? "",
  });
  console.log(block);
  if (env.GITHUB_OUTPUT) {
    const delimiter = `EOF_${randomUUID()}`;
    appendFileSync(
      env.GITHUB_OUTPUT,
      `markdown<<${delimiter}\n${block}\n${delimiter}\n`,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
