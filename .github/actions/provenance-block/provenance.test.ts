import { describe, expect, it } from "vitest";
import { provenanceBlock } from "./provenance";

const implementRun = {
  serverUrl: "https://github.com",
  repository: "MattPereira/open-caddie",
  runId: "48160188274",
  attempt: "2",
  job: "implement",
  closes: "608",
  spec: "",
  langfuseHost: "https://us.cloud.langfuse.com",
  langfuseProjectId: "cmabc123",
};

const factory =
  "[Factory](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/2)";
const langfuse =
  "[Langfuse](https://us.cloud.langfuse.com/project/cmabc123/sessions/run-48160188274-2-implement)";

describe("provenanceBlock", () => {
  it("lists the issue it closes, the Factory run attempt and the run's Langfuse session", () => {
    expect(provenanceBlock(implementRun)).toBe(
      [
        "| Issue | Builder | Trace |",
        "| --- | --- | --- |",
        `| Closes #608 | ${factory} | ${langfuse} |`,
      ].join("\n"),
    );
  });

  it("names the spec a ticket belongs to", () => {
    expect(
      provenanceBlock({ ...implementRun, closes: "571", spec: "540" }),
    ).toBe(
      [
        "| Issue | Builder | Spec | Trace |",
        "| --- | --- | --- | --- |",
        `| Closes #571 | ${factory} | #540 | ${langfuse} |`,
      ].join("\n"),
    );
  });

  it("leaves out the trace when the Langfuse project id is unset", () => {
    expect(provenanceBlock({ ...implementRun, langfuseProjectId: "" })).toBe(
      [
        "| Issue | Builder |",
        "| --- | --- |",
        `| Closes #608 | ${factory} |`,
      ].join("\n"),
    );
  });

  it("leaves out the trace when the Langfuse host is unset", () => {
    expect(
      provenanceBlock({ ...implementRun, langfuseHost: "" }),
    ).not.toContain("Trace");
  });

  it("starts at the Builder when a review verdict closes no issue", () => {
    expect(
      provenanceBlock({ ...implementRun, job: "review", closes: "" }),
    ).toBe(
      [
        "| Builder | Trace |",
        "| --- | --- |",
        `| ${factory} | [Langfuse](https://us.cloud.langfuse.com/project/cmabc123/sessions/run-48160188274-2-review) |`,
      ].join("\n"),
    );
  });

  it("drops trailing slashes from the Langfuse host", () => {
    expect(
      provenanceBlock({
        ...implementRun,
        langfuseHost: "https://us.cloud.langfuse.com//",
      }),
    ).toContain("(https://us.cloud.langfuse.com/project/");
  });
});
