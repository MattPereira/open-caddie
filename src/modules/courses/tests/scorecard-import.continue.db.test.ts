import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport, getCourseForEdit } from "../server";
import {
  importActors,
  importsParsing,
  parsedHoles,
  parsedScorecard,
  parsedTee,
} from "./scorecard-import-fixtures";

type Scorecard = Parameters<typeof importsParsing>[0];
type Intent = Parameters<
  ReturnType<typeof createCourseScorecardImport>["continue"]
>[0]["intent"];

describe("Course Scorecard Import, continued over several steps", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  /** Starts a new-course import and applies each intent in turn. */
  async function steps(scorecard: Scorecard, intents: Intent[]) {
    const scorecardImports = importsParsing(scorecard);
    const started = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Continue ${crypto.randomUUID()}` },
      stagedScorecardImageHandle: `continue-${run.tag}`,
    });
    const outcomes = [started];
    for (const intent of intents) {
      const last = required(outcomes.at(-1), "outcome");
      if (last.outcome !== "paused") throw new Error(last.outcome);
      outcomes.push(
        await scorecardImports.continue({
          actorId: run.actorId,
          importId: last.import.id,
          expectedRevision: last.import.revision,
          intent,
        }),
      );
    }
    return outcomes;
  }

  it("accepts a hole correction, then asks again for warnings acknowledged before it", async () => {
    const holes = parsedHoles();
    holes[1] = { ...holes[1], handicap: 1 };
    const [, acknowledged, corrected, published] = await steps(
      {
        tees: [parsedTee("Blue", { rating: 71, slope: 125 })],
        holes,
        warnings: [{ scope: "hole", message: "par OUT differs" }],
      },
      [
        { kind: "resolve", acknowledgeWarnings: ["warning:0"] },
        {
          kind: "resolve",
          corrections: {
            holes: { "hole:1": { hole: 2, par: 5, handicap: 2 } },
          },
        },
        { kind: "resolve", acknowledgeWarnings: ["warning:0"] },
      ],
    );
    expect(acknowledged.outcome).toBe("paused");
    expect(corrected).toMatchObject({
      outcome: "paused",
      import: {
        prompts: [{ id: "warning:0", kind: "warning_acknowledgement" }],
      },
    });
    expect(published.outcome).toBe("published");
    if (published.outcome !== "published") return;
    expect(published.import.audit?.events.map(({ event }) => event)).toEqual([
      "started",
      "resolved",
      "resolved",
      "resolved",
      "published",
    ]);
    const course = required(await getCourseForEdit(published.handle), "course");
    expect(course.holes[1]).toMatchObject({ hole: 2, par: 5, handicap: 2 });
  });

  it("keeps earlier exclusions and acknowledgements through later answers", async () => {
    const outcomes = await steps(
      {
        tees: [
          parsedTee("Blue", { rating: 71, slope: 125 }),
          parsedTee("Red"),
          parsedTee("Junk", { rating: 60, slope: 100 }),
        ],
        warnings: [{ scope: "tee", message: "Red OUT yards differ" }],
      },
      [
        { kind: "resolve", excludeTees: ["tee:2"] },
        { kind: "resolve", acknowledgeWarnings: ["warning:0"] },
        {
          kind: "resolve",
          teeMetadata: { "tee:1:metadata": { rating: 69, slope: 118 } },
        },
      ],
    );
    const published = required(outcomes.at(-1), "outcome");
    expect(published.outcome).toBe("published");
    if (published.outcome !== "published") return;
    const course = required(await getCourseForEdit(published.handle), "course");
    expect(course.tees.map((tee) => tee.name)).toEqual(["Blue", "Red"]);
  });

  it("audits a successful retry by the actor who retried", async () => {
    let attempts = 0;
    const retrying = createCourseScorecardImport({
      async parseScorecardImage() {
        attempts += 1;
        if (attempts === 1) throw new Error("temporary parser failure");
        return parsedScorecard({
          tees: [parsedTee("Blue", { rating: 71, slope: 125 })],
        });
      },
    });
    const paused = await retrying.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Retried ${run.tag}` },
      stagedScorecardImageHandle: `retried-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const published = await retrying.continue({
      actorId: run.secondActorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: { kind: "retry_parsing" },
    });
    expect(published.outcome).toBe("published");
    if (published.outcome !== "published") return;
    expect(
      published.import.audit?.events.map(({ event, actorId }) => [
        event,
        actorId,
      ]),
    ).toEqual([
      ["started", run.actorId],
      ["retried", run.secondActorId],
      ["published", "system"],
    ]);
  });

  it("after a failed start or replacement, shows nothing parsed and asks only for the holes, a retry or a replacement", async () => {
    const failing = createCourseScorecardImport({
      async parseScorecardImage() {
        throw new Error("unreadable");
      },
    });
    const paused = await failing.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Failed Replacement ${run.tag}` },
      stagedScorecardImageHandle: `unreadable-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const unparsed = {
      parsed: { tees: [], holes: [] },
      prompts: [
        { id: "course:holes:validation", kind: "course_holes_validation" },
        { id: "retry:parsing", kind: "retry_parsing" },
        { id: "replace:scorecard-image", kind: "replace_scorecard_image" },
      ],
    };
    expect(paused.import).toMatchObject(unparsed);
    expect(paused.import.prompts).toHaveLength(3);
    const replaced = await failing.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: {
        kind: "replace_scorecard_image",
        stagedScorecardImageHandle: `unreadable-too-${run.tag}`,
      },
    });
    expect(replaced).toMatchObject({
      outcome: "paused",
      import: {
        parsed: { tees: [], holes: [] },
        prompts: [
          { id: "course:holes:validation", kind: "course_holes_validation" },
          { id: "retry:parsing", kind: "retry_parsing" },
          { id: "replace:scorecard-image", kind: "replace_scorecard_image" },
        ],
      },
    });
    if (replaced.outcome !== "paused") return;
    expect(replaced.import.prompts).toHaveLength(3);
  });

  it("maps an ambiguously named parsed tee onto a Placeholder Tee", async () => {
    const { course } = await fixtures.course({
      name: `Ambiguous Placeholder ${crypto.randomUUID()}`,
      tees: [
        { name: "Blue", rating: "69", slope: 115 },
        { name: "blue", rating: "70", slope: 120 },
        { name: "Unknown", rating: "68", slope: 110 },
      ].map((tee, sortOrder) => ({
        ...tee,
        color: "",
        yardages: Array.from({ length: 18 }, () => "" as const),
        sortOrder,
      })),
    });
    const before = required(await getCourseForEdit(course.handle), "course");
    const placeholder = required(
      before.tees.find((tee) => tee.name === "Unknown"),
      "placeholder",
    );
    const scorecardImports = importsParsing({
      tees: [parsedTee("BLUE", { rating: 71, slope: 125 })],
      holes: [],
    });
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: course.id },
      stagedScorecardImageHandle: `ambiguous-placeholder-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const published = await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: {
        kind: "resolve",
        placeholderResolutions: {
          [String(placeholder.id)]: { kind: "map", teeId: "tee:0" },
        },
      },
    });
    expect(published.outcome).toBe("published");
    const after = required(await getCourseForEdit(course.handle), "course");
    expect(after.tees).toContainEqual(
      expect.objectContaining({ id: placeholder.id, name: "BLUE" }),
    );
  });
});
