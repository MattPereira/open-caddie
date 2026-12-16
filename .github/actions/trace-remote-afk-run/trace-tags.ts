import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface TracedRun {
  workflowRef: string;
  job: string;
  runId: string;
  attempt: string;
  status: string;
  issues: string;
  pr: string;
  spec: string;
}

const MAX_TAGS = 20;

export function traceTags(run: TracedRun): {
  tags: string[];
  droppedIssues: number[];
} {
  const workflow = run.workflowRef
    .replace(/@.*$/, "")
    .replace(/^.*\//, "")
    .replace(/\.yml$/, "")
    .replace(/^agent-/, "");
  const tags = [
    "ci",
    `workflow:${workflow}`,
    `job:${run.job}`,
    `run:${run.runId}/${run.attempt}`,
    `status:${run.status}`,
    ...trailingNumbers(run.pr).map((pr) => `pr:${pr}`),
    ...trailingNumbers(run.spec).map((spec) => `spec:${spec}`),
  ];
  const issues = trailingNumbers(run.issues);
  const room = MAX_TAGS - tags.length;
  return {
    tags: [...tags, ...issues.slice(0, room).map((issue) => `issue:${issue}`)],
    droppedIssues: issues.slice(room),
  };
}

function trailingNumbers(field: string): number[] {
  const found = (field.match(/\d+(?=\s|$)/g) ?? []).map(Number);
  return [...new Set(found)].sort((a, b) => a - b);
}

function main() {
  const env = process.env;
  const { tags, droppedIssues } = traceTags({
    workflowRef: env.GITHUB_WORKFLOW_REF ?? "",
    job: env.GITHUB_JOB ?? "",
    runId: env.GITHUB_RUN_ID ?? "",
    attempt: env.GITHUB_RUN_ATTEMPT ?? "",
    status: env.STATUS ?? "",
    issues: env.ISSUES ?? "",
    pr: env.PR ?? "",
    spec: env.SPEC ?? "",
  });
  if (droppedIssues.length > 0)
    console.log(
      `::warning::Langfuse takes ${MAX_TAGS} tags, so these issues are not tagged: ${droppedIssues.join(" ")}`,
    );
  console.log(`Tags: ${tags.join(",")}`);
  if (env.GITHUB_OUTPUT)
    appendFileSync(env.GITHUB_OUTPUT, `tags=${tags.join(",")}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
