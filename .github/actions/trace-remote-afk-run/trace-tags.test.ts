import { describe, expect, it } from "vitest";
import { traceTags } from "./trace-tags";

const implementRun = {
  workflowRef:
    "MattPereira/open-caddie/.github/workflows/agent-implement.yml@refs/heads/main",
  job: "implement",
  runId: "48160188274",
  attempt: "2",
  status: "success",
  issues: "436",
  pr: "",
  spec: "",
};

describe("traceTags", () => {
  it("tags an implement run with its workflow, job, run attempt, issue and status", () => {
    expect(traceTags(implementRun).tags).toEqual([
      "ci",
      "workflow:implement",
      "job:implement",
      "run:48160188274/2",
      "status:success",
      "issue:436",
    ]);
  });

  it("tags a spec ticket job with its ticket, spec, and the PR its URL names", () => {
    const tags = traceTags({
      ...implementRun,
      workflowRef:
        "MattPereira/open-caddie/.github/workflows/agent-implement-spec.yml@refs/heads/main",
      issues: "571 540",
      pr: "https://github.com/MattPereira/open-caddie/pull/580",
      spec: "540",
    }).tags;
    expect(tags).toContain("workflow:implement-spec");
    expect(tags.filter((tag: string) => /^(issue|pr|spec):/.test(tag))).toEqual(
      ["pr:580", "spec:540", "issue:540", "issue:571"],
    );
  });

  it("keeps an explore batch's lowest issues within Langfuse's 20 tags and names the rest", () => {
    const batch = Array.from({ length: 17 }, (_, i) => 101 + i);
    const { tags, droppedIssues } = traceTags({
      ...implementRun,
      issues: batch.reverse().join(" "),
    });
    expect(tags).toHaveLength(20);
    expect(tags.at(-1)).toBe("issue:115");
    expect(droppedIssues).toEqual([116, 117]);
  });

  it("drops no issue when the batch fits", () => {
    expect(traceTags(implementRun).droppedIssues).toEqual([]);
  });
});
