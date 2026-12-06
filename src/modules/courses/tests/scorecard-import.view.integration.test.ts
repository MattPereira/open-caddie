import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport, getCourseForEdit } from "../server";
import {
  importActors,
  importsParsing,
  parsedHoles,
  parsedTee,
} from "./scorecard-import-fixtures";

type Intent = Parameters<
  ReturnType<typeof createCourseScorecardImport>["continue"]
>[0]["intent"];

describe("Course Scorecard Import view", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  it("shows an existing-course import's target, matches and prompts as it's resolved", async () => {
    const { course } = await fixtures.course({
      name: `View ${crypto.randomUUID()}`,
      tees: [
        { name: "Blue", rating: "69", slope: 115 },
        { name: "blue", rating: "70", slope: 120 },
        { name: "Unknown", rating: "68", slope: 110 },
        { name: "White", rating: "67", slope: 108 },
      ].map((tee, sortOrder) => ({
        ...tee,
        color: "",
        yardages: Array.from({ length: 18 }, () => "" as const),
        sortOrder,
      })),
    });
    const before = required(await getCourseForEdit(course.handle), "course");
    const [blue, lowerBlue, unknown, white] = before.tees.map((tee) => tee.id);
    const scorecardImports = importsParsing({
      tees: [
        parsedTee("BLUE", { rating: 71, slope: 125 }),
        parsedTee("Gold"),
        parsedTee("Red"),
        parsedTee("White"),
      ],
    });
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: course.id },
      stagedScorecardImageHandle: `view-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    expect(paused.import.target).toEqual({
      kind: "existing",
      id: course.id,
      name: before.name,
      handle: course.handle,
    });
    expect(paused.import.parsed.holes[0]).toEqual({
      hole: 1,
      par: 4,
      handicap: 1,
      id: "hole:0",
    });
    expect(paused.import.proposedMatches).toEqual([
      {
        teeId: "tee:0",
        parsedName: "BLUE",
        kind: "ambiguous",
        existingTeeIds: [blue, lowerBlue],
      },
      { teeId: "tee:1", parsedName: "Gold", kind: "new", existingTeeIds: [] },
      { teeId: "tee:2", parsedName: "Red", kind: "new", existingTeeIds: [] },
      {
        teeId: "tee:3",
        parsedName: "White",
        kind: "exact",
        existingTeeIds: [white],
      },
    ]);
    expect(paused.import.prompts).toEqual(
      expect.arrayContaining([
        {
          id: "tee:0:match",
          kind: "tee_match",
          teeIndex: 0,
          teeName: "BLUE",
          existingTeeIds: [blue, lowerBlue],
        },
        {
          id: `placeholder:${unknown}`,
          kind: "placeholder_tee",
          teeId: unknown,
          teeName: "Unknown",
        },
      ]),
    );

    const resolve = async (
      previous: typeof paused,
      intent: Omit<Extract<Intent, { kind: "resolve" }>, "kind">,
    ) => {
      const outcome = await scorecardImports.continue({
        actorId: run.actorId,
        importId: previous.import.id,
        expectedRevision: previous.import.revision,
        intent: { kind: "resolve", ...intent },
      });
      if (outcome.outcome !== "paused") throw new Error(outcome.outcome);
      return outcome;
    };
    const mapped = await resolve(paused, {
      placeholderResolutions: {
        [String(unknown)]: { kind: "map", teeId: "tee:1" },
      },
    });
    // Gold takes the placeholder's metadata; Red, mapped to nothing, doesn't,
    // and BLUE is still ambiguous.
    expect(mapped.import.prompts.map((prompt) => prompt.id)).toEqual([
      "tee:2:metadata",
      "tee:0:match",
      "tee:2:validation",
    ]);
    const excluded = await resolve(mapped, { excludeTees: ["tee:0"] });
    expect(excluded.import.parsed.tees.map((tee) => tee.excluded)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(excluded.import.prompts.map((prompt) => prompt.id)).toEqual([
      "tee:2:metadata",
      "tee:2:validation",
    ]);
  });

  it("shows no intents once published", async () => {
    const published = await importsParsing({
      tees: [parsedTee("Blue", { rating: 71, slope: 125 })],
    }).start({
      actorId: run.actorId,
      target: { kind: "new", name: `No Intents ${run.tag}` },
      stagedScorecardImageHandle: `no-intents-${run.tag}`,
    });
    expect(published).toMatchObject({
      outcome: "published",
      import: { allowedIntents: [], prompts: [] },
    });
  });

  it("publishes a correction to every field of a tee", async () => {
    const scorecardImports = importsParsing({
      tees: [parsedTee("Blue")],
      holes: parsedHoles(),
    });
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Corrected ${run.tag}` },
      stagedScorecardImageHandle: `corrected-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const yardages = Array.from({ length: 18 }, (_, hole) => 300 + hole);
    const published = await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: {
        kind: "resolve",
        corrections: {
          tees: {
            "tee:0": {
              name: "Black",
              color: "black",
              rating: 73.5,
              slope: 140,
              yardages,
            },
          },
        },
      },
    });
    expect(published.outcome).toBe("published");
    if (published.outcome !== "published") return;
    const stored = required(await getCourseForEdit(published.handle), "course");
    expect(stored.tees).toEqual([
      expect.objectContaining({
        name: "Black",
        color: "black",
        rating: "73.5",
        slope: 140,
        yardages,
      }),
    ]);
  });
});
