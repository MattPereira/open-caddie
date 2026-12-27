import type { ListedRun, WorkflowRun } from "./runs";

export const now = new Date("2026-12-17T12:00:00Z");
export const repoUrl = "https://github.com/MattPereira/open-caddie";

export const workflowRun = (id: string, runCount = 1): WorkflowRun => ({
  id,
  workflow: "implement",
  title: `Issue ${id}`,
  runCount,
  checkSuiteId: `suite-${id}`,
  latestRun: { startedAt: "2026-12-16T10:00:00Z", conclusion: "success" },
});

export const tracedSteps = [
  "Run the agent",
  "Upload the Remote AFK run",
  "Trace the Remote AFK run in Langfuse",
];

export const listed = (
  id: string,
  startedAt: string,
  stepNames = tracedSteps,
  n = 1,
): ListedRun => ({
  workflowRun: workflowRun(id),
  n,
  startedAt,
  conclusion: "success",
  stepNames,
});

export const runLink = (text: string, runId: string) =>
  `[${text}](${repoUrl}/actions/runs/${runId}/attempts/1)`;
