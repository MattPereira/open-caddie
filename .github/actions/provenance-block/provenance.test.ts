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

describe("provenanceBlock", () => {
  it("lists the issue it closes, the Factory run and the run's Langfuse session", () => {
    expect(provenanceBlock(implementRun)).toBe(
      [
        "| Issue | Closes #608 |",
        "| --- | --- |",
        "| **Lane** | Factory · [run 48160188274/2](https://github.com/MattPereira/open-caddie/actions/runs/48160188274) |",
        "| **Trace** | [Langfuse](https://us.cloud.langfuse.com/project/cmabc123/sessions/run-48160188274-2-implement) |",
      ].join("\n"),
    );
  });

  it("names the spec a ticket belongs to", () => {
    expect(
      provenanceBlock({ ...implementRun, closes: "571", spec: "540" }),
    ).toContain(
      "| Issue | Closes #571 |\n| --- | --- |\n| **Lane** | Factory · [run 48160188274/2](https://github.com/MattPereira/open-caddie/actions/runs/48160188274) |\n| **Spec** | #540 |\n| **Trace** | ",
    );
  });

  it("heads the table with the Lane when the run closes no issue", () => {
    expect(provenanceBlock({ ...implementRun, closes: "" })).toMatch(
      /^\| Lane \| Factory · \[run 48160188274\/2\]\(\S+\) \|\n\| --- \| --- \|\n\| \*\*Trace\*\* \| /,
    );
  });

  it("leaves out the trace when the Langfuse project id is unset", () => {
    expect(
      provenanceBlock({ ...implementRun, langfuseProjectId: "" }),
    ).not.toContain("Trace");
  });

  it("leaves out the trace when the Langfuse host is unset", () => {
    expect(
      provenanceBlock({ ...implementRun, langfuseHost: "" }),
    ).not.toContain("Trace");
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
