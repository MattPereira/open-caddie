import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { HOLE_COUNT } from "@/modules/courses";
import { createFixtures } from "@/test/fixtures";
import { getCourseForEdit } from "../server";
import {
  importActors,
  importsParsing,
  parsedHoles,
  parsedTee,
} from "./scorecard-import-fixtures";

type Scorecard = Parameters<typeof importsParsing>[0];

describe("Course Scorecard Import validation of a new course", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  const complete = { rating: 71.2, slope: 128 };

  function yards(hole1: number) {
    return [hole1, ...Array<number>(HOLE_COUNT - 1).fill(400)];
  }

  async function start(scorecard: Scorecard) {
    const scorecardImports = importsParsing(scorecard);
    const outcome = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Validated ${crypto.randomUUID()}` },
      stagedScorecardImageHandle: `validation-${run.tag}`,
    });
    return { scorecardImports, outcome };
  }

  function holesWith(index: number, change: object) {
    return parsedHoles().map((hole, i) =>
      i === index ? { ...hole, ...change } : hole,
    );
  }

  it.each([
    ["slope 55", { ...complete, slope: 55 }],
    ["slope 155", { ...complete, slope: 155 }],
    ["a rating just above zero", { ...complete, rating: 0.1 }],
    ["a 50-yard hole", { ...complete, yardages: yards(50) }],
    ["an 800-yard hole", { ...complete, yardages: yards(800) }],
  ])("publishes a tee with %s", async (_, tee) => {
    const { outcome } = await start({ tees: [parsedTee("Blue", tee)] });
    expect(outcome.outcome).toBe("published");
  });

  it.each([
    ["slope 54", { ...complete, slope: 54 }],
    ["slope 156", { ...complete, slope: 156 }],
    ["a zero rating", { ...complete, rating: 0 }],
    ["a 49-yard hole", { ...complete, yardages: yards(49) }],
    ["an 801-yard hole", { ...complete, yardages: yards(801) }],
    ["a fractional yardage", { ...complete, yardages: yards(400.5) }],
    ["17 yardages", { ...complete, yardages: yards(400).slice(1) }],
  ])("asks to fix a tee with %s", async (_, tee) => {
    const { outcome } = await start({ tees: [parsedTee("Blue", tee)] });
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: {
        prompts: [
          {
            id: "tee:0:validation",
            kind: "tee_validation",
            teeIndex: 0,
            teeName: "Blue",
          },
        ],
      },
    });
  });

  it("asks to fix a tee with a blank name", async () => {
    const { outcome } = await start({ tees: [parsedTee("  ", complete)] });
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: { prompts: [{ kind: "tee_validation", teeIndex: 0 }] },
    });
  });

  it.each([
    ["slope", { rating: 71.2 }],
    ["rating", { slope: 128 }],
  ])("asks for metadata when only the %s is missing", async (_, metadata) => {
    const { outcome } = await start({
      tees: [parsedTee("Blue", metadata)],
    });
    expect(outcome.outcome).toBe("paused");
    if (outcome.outcome !== "paused") return;
    expect(outcome.import.prompts).toContainEqual({
      id: "tee:0:metadata",
      kind: "tee_metadata",
      teeIndex: 0,
      teeName: "Blue",
    });
  });

  it("asks to fix both tees sharing a name, ignoring case and spaces, until one is excluded", async () => {
    const { scorecardImports, outcome } = await start({
      tees: [parsedTee("Blue", complete), parsedTee(" blue ", complete)],
    });
    expect(outcome.outcome).toBe("paused");
    if (outcome.outcome !== "paused") return;
    expect(outcome.import.prompts.map((prompt) => prompt.id)).toEqual([
      "tee:0:validation",
      "tee:1:validation",
    ]);

    const published = await scorecardImports.continue({
      actorId: run.actorId,
      importId: outcome.import.id,
      expectedRevision: outcome.import.revision,
      intent: { kind: "resolve", excludeTees: ["tee:1"] },
    });
    expect(published.outcome).toBe("published");
    if (published.outcome !== "published") return;
    const stored = required(await getCourseForEdit(published.handle), "course");
    expect(stored.tees.map((tee) => tee.name)).toEqual(["Blue"]);
  });

  it("stays paused, publishing nothing, when every tee is excluded", async () => {
    const { scorecardImports, outcome } = await start({
      tees: [parsedTee("Blue", complete), parsedTee("Blue", complete)],
    });
    expect(outcome.outcome).toBe("paused");
    if (outcome.outcome !== "paused") return;

    const continued = await scorecardImports.continue({
      actorId: run.actorId,
      importId: outcome.import.id,
      expectedRevision: outcome.import.revision,
      intent: { kind: "resolve", excludeTees: ["tee:0", "tee:1"] },
    });
    expect(continued.outcome).toBe("paused");
    expect(
      await getCourseForEdit(outcome.import.target.handle),
    ).toBeUndefined();
  });

  it.each([
    ["par 2", { par: 2 }],
    ["par 7", { par: 7 }],
  ])("publishes a hole with %s", async (_, change) => {
    const { outcome } = await start({
      tees: [parsedTee("Blue", complete)],
      holes: holesWith(0, change),
    });
    expect(outcome.outcome).toBe("published");
  });

  it.each([
    ["par 1", { par: 1 }],
    ["par 8", { par: 8 }],
    ["handicap 0", { handicap: 0 }],
    ["handicap 19", { handicap: 19 }],
    ["the wrong hole number", { hole: 2 }],
  ])("asks to fix a hole with %s", async (_, change) => {
    const { outcome } = await start({
      tees: [parsedTee("Blue", complete)],
      holes: holesWith(0, change),
    });
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: {
        prompts: [
          { id: "hole:0:validation", kind: "hole_validation", holeIndex: 0 },
        ],
      },
    });
  });

  it("asks to fix both holes sharing a handicap", async () => {
    const { outcome } = await start({
      tees: [parsedTee("Blue", complete)],
      holes: holesWith(1, { handicap: 1 }),
    });
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: {
        prompts: [{ id: "hole:0:validation" }, { id: "hole:1:validation" }],
      },
    });
  });

  it("asks to fix a course without 18 holes", async () => {
    const { outcome } = await start({
      tees: [parsedTee("Blue", complete)],
      holes: parsedHoles().slice(0, HOLE_COUNT - 1),
    });
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: {
        prompts: [
          { id: "course:holes:validation", kind: "course_holes_validation" },
        ],
      },
    });
  });

  it("saves trimmed tee names and no color when none was read", async () => {
    const { outcome } = await start({
      tees: [
        parsedTee(" Blue ", { ...complete, color: "blue" }),
        parsedTee("White", { rating: 69.5, slope: 118 }),
      ],
    });
    expect(outcome.outcome).toBe("published");
    if (outcome.outcome !== "published") return;
    const stored = required(await getCourseForEdit(outcome.handle), "course");
    expect(
      stored.tees.map(({ name, color, rating, slope, sortOrder }) => ({
        name,
        color,
        rating,
        slope,
        sortOrder,
      })),
    ).toEqual([
      { name: "Blue", color: "blue", rating: "71.2", slope: 128, sortOrder: 0 },
      { name: "White", color: null, rating: "69.5", slope: 118, sortOrder: 1 },
    ]);
  });
});
