import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { type GuardGitHub, skipIfAlreadyBuilt } from "./implement-guard";

const TICKET = 878;
const RUN_URL = "https://example.com/runs/2";

type Pulls = Awaited<ReturnType<GuardGitHub["closingPulls"]>>;

function fakeGitHub(pullsByIssue: Record<number, Pulls>) {
  const comments: { issue: number; body: string }[] = [];
  const gh: GuardGitHub = {
    closingPulls: async (issue) => pullsByIssue[issue] ?? [],
    comment: async (issue, body) => {
      comments.push({ issue, body });
    },
  };
  return { gh, comments };
}

describe("skipIfAlreadyBuilt", () => {
  it("skips a ticket an open PR closes, and names the PR on the ticket", async () => {
    const { gh, comments } = fakeGitHub({
      [TICKET]: [
        { number: 880, state: "CLOSED" },
        { number: 890, state: "OPEN" },
      ],
    });

    expect(await skipIfAlreadyBuilt(TICKET, RUN_URL, gh)).toEqual([890]);
    expect(comments).toEqual([
      { issue: TICKET, body: expect.stringContaining("ticket: #890.") },
    ]);
    expect(comments[0].body).toContain(RUN_URL);
    expect(comments[0].body).toContain("<!-- factory:status -->");
  });

  it("names every open PR", async () => {
    const { gh, comments } = fakeGitHub({
      [TICKET]: [
        { number: 890, state: "OPEN" },
        { number: 896, state: "OPEN" },
      ],
    });

    expect(await skipIfAlreadyBuilt(TICKET, RUN_URL, gh)).toEqual([890, 896]);
    expect(comments[0].body).toContain("#890, #896");
  });

  it.each<[string, Pulls]>([
    ["no PR", []],
    ["only a closed PR", [{ number: 890, state: "CLOSED" }]],
    ["only a merged PR", [{ number: 890, state: "MERGED" }]],
  ])("builds a ticket with %s, without a comment", async (_, pulls) => {
    const { gh, comments } = fakeGitHub({ [TICKET]: pulls });

    expect(await skipIfAlreadyBuilt(TICKET, RUN_URL, gh)).toEqual([]);
    expect(comments).toEqual([]);
  });
});

describe("agent-implement.yml", () => {
  const workflow = readFileSync(
    fileURLToPath(new URL("../workflows/agent-implement.yml", import.meta.url)),
    "utf8",
  );
  const steps = workflow
    .split(/^ {6}- name: /m)
    .slice(1)
    .map((text) => ({
      name: text.split("\n")[0],
      condition: /^ {8}if: (.*)$/m.exec(text)?.[1] ?? "",
      text,
    }));
  const guard = steps.findIndex((step) =>
    step.text.includes("node .github/scripts/implement-guard.ts"),
  );

  it("runs the guard before the build", () => {
    expect(steps[guard].text).toContain("id: guard");
    expect(guard).toBeLessThan(
      steps.findIndex((step) => step.name === "Build the ticket"),
    );
  });

  it("runs only the label cleanup after the guard skips a build", () => {
    const ungated = steps
      .slice(guard + 1)
      .filter(
        (step) =>
          !step.condition.includes("steps.guard.outputs.open-pulls == ''"),
      )
      .map((step) => step.name);

    expect(ungated).toEqual([
      "Mark blocked on failure",
      "Always remove in-progress",
    ]);
  });
});
