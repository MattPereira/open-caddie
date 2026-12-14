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
  const runUrl = `${run.serverUrl}/${run.repository}/actions/runs/${run.runId}`;
  const session = `run-${run.runId}-${run.attempt}-${run.job}`;
  const host = run.langfuseHost.replace(/\/+$/, "");
  const lane = `Factory · [run ${run.runId}/${run.attempt}](${runUrl})`;
  const trace =
    host &&
    run.langfuseProjectId &&
    `[Langfuse](${host}/project/${run.langfuseProjectId}/sessions/${session})`;
  const header = run.closes
    ? `| Issue | Closes #${run.closes} |`
    : `| Lane | ${lane} |`;
  return [
    header,
    "| --- | --- |",
    run.closes && `| **Lane** | ${lane} |`,
    run.spec && `| **Spec** | #${run.spec} |`,
    trace && `| **Trace** | ${trace} |`,
  ]
    .filter(Boolean)
    .join("\n");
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
