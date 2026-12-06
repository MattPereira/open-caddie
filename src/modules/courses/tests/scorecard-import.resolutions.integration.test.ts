import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport, getCourseForEdit } from "../server";
import {
  importActors,
  importsParsing,
  parsedTee,
} from "./scorecard-import-fixtures";

type Intent = Extract<
  Parameters<
    ReturnType<typeof createCourseScorecardImport>["continue"]
  >[0]["intent"],
  { kind: "resolve" }
>;

describe("Course Scorecard Import resolutions", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  /**
   * An existing course with a Blue tee and two Placeholder Tees, and an import
   * of new Gold and Red tees, paused on the placeholders.
   */
  async function pausedOnPlaceholders(
    gold: Partial<Parameters<typeof parsedTee>[1]> = {
      rating: 71,
      slope: 125,
    },
  ) {
    const { course } = await fixtures.course({
      name: `Resolutions ${crypto.randomUUID()}`,
      tees: [
        { name: "Blue", rating: "69", slope: 115 },
        { name: "Unknown", rating: "68.5", slope: 110 },
        { name: "unkown", rating: "67", slope: 108 },
      ].map((tee, sortOrder) => ({
        ...tee,
        color: "",
        yardages: Array.from({ length: 18 }, () => "" as const),
        sortOrder,
      })),
    });
    const tees = required(await getCourseForEdit(course.handle), "course").tees;
    const id = (name: string) =>
      required(
        tees.find((tee) => tee.name === name),
        name,
      ).id;
    const scorecardImports = importsParsing({
      tees: [
        parsedTee("Gold", gold),
        parsedTee("Red", { rating: 70, slope: 120 }),
      ],
      warnings: [{ scope: "tee", message: "Gold OUT yards differ" }],
    });
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: course.id },
      stagedScorecardImageHandle: `resolutions-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const resolve = (intent: Omit<Intent, "kind">) =>
      scorecardImports.continue({
        actorId: run.actorId,
        importId: paused.import.id,
        expectedRevision: paused.import.revision,
        intent: { kind: "resolve", ...intent },
      });
    return {
      course,
      blue: id("Blue"),
      unknown: id("Unknown"),
      unkown: id("unkown"),
      resolve,
    };
  }

  type Setup = Awaited<ReturnType<typeof pausedOnPlaceholders>>;
  const bad = (value: unknown) => value as never;

  it.each<[string, (setup: Setup) => Omit<Intent, "kind">]>([
    [
      "a correction to an unknown tee",
      () => ({
        corrections: { tees: { "tee:9": { name: "X" } } },
      }),
    ],
    [
      "a text rating",
      () => ({
        corrections: { tees: { "tee:0": bad({ rating: "70" }) } },
      }),
    ],
    [
      "a numeric tee name",
      () => ({
        corrections: { tees: { "tee:0": bad({ name: 5 }) } },
      }),
    ],
    [
      "an unknown tee field",
      () => ({
        corrections: { tees: { "tee:0": bad({ par: 4 }) } },
      }),
    ],
    [
      "text yardages",
      () => ({
        corrections: { tees: { "tee:0": bad({ yardages: ["400"] }) } },
      }),
    ],
    [
      "yardages that aren't a list",
      () => ({
        corrections: { tees: { "tee:0": bad({ yardages: 400 }) } },
      }),
    ],
    [
      "an empty tee correction",
      () => ({
        corrections: { tees: { "tee:0": bad(null) } },
      }),
    ],
    [
      "a correction to an unknown hole",
      () => ({
        corrections: { holes: { "hole:99": { par: 4 } } },
      }),
    ],
    [
      "an unknown hole field",
      () => ({
        corrections: { holes: { "hole:0": bad({ yards: 4 }) } },
      }),
    ],
    [
      "a text par",
      () => ({
        corrections: { holes: { "hole:0": bad({ par: "4" }) } },
      }),
    ],
    [
      "an empty hole correction",
      () => ({
        corrections: { holes: { "hole:0": bad(null) } },
      }),
    ],
    [
      "a match for an unknown tee",
      () => ({
        teeResolutions: { "tee:9": { kind: "new" } },
      }),
    ],
    [
      "a match to another course's tee",
      () => ({
        teeResolutions: { "tee:0": { kind: "existing", teeId: 2_000_000_000 } },
      }),
    ],
    [
      "a fractional tee id",
      ({ blue }) => ({
        teeResolutions: { "tee:0": { kind: "existing", teeId: blue + 0.5 } },
      }),
    ],
    [
      "an unknown kind of match",
      () => ({
        teeResolutions: { "tee:0": bad({ kind: "merge" }) },
      }),
    ],
    ["an empty match", () => ({ teeResolutions: { "tee:0": bad(null) } })],
    [
      "two tees matched to one",
      ({ blue }) => ({
        teeResolutions: {
          "tee:0": { kind: "existing", teeId: blue },
          "tee:1": { kind: "existing", teeId: blue },
        },
      }),
    ],
    [
      "a placeholder answer for a real tee",
      ({ blue }) => ({
        placeholderResolutions: { [blue]: { kind: "keep" } },
      }),
    ],
    [
      "an unknown kind of placeholder answer",
      ({ unknown }) => ({
        placeholderResolutions: { [unknown]: bad({ kind: "drop" }) },
      }),
    ],
    [
      "an empty placeholder answer",
      ({ unknown }) => ({
        placeholderResolutions: { [unknown]: bad(null) },
      }),
    ],
    [
      "a placeholder mapped to an unknown tee",
      ({ unknown }) => ({
        placeholderResolutions: { [unknown]: { kind: "map", teeId: "tee:9" } },
      }),
    ],
    [
      "a placeholder mapped to a matched tee",
      ({ unknown, blue }) => ({
        teeResolutions: { "tee:0": { kind: "existing", teeId: blue } },
        placeholderResolutions: { [unknown]: { kind: "map", teeId: "tee:0" } },
      }),
    ],
    [
      "a placeholder mapped to an excluded tee",
      ({ unknown }) => ({
        excludeTees: ["tee:0"],
        placeholderResolutions: { [unknown]: { kind: "map", teeId: "tee:0" } },
      }),
    ],
    [
      "two placeholders mapped to one tee",
      ({ unknown, unkown }) => ({
        placeholderResolutions: {
          [unknown]: { kind: "map", teeId: "tee:0" },
          [unkown]: { kind: "map", teeId: "tee:0" },
        },
      }),
    ],
    [
      "a tee correction that isn't an object",
      () => ({ corrections: { tees: { "tee:0": bad(5) } } }),
    ],
    [
      "a tee correction with one bad field",
      () => ({
        corrections: { tees: { "tee:0": bad({ name: "X", rating: "70" }) } },
      }),
    ],
    [
      "yardages with one text value",
      () => ({
        corrections: { tees: { "tee:0": bad({ yardages: [400, "x"] }) } },
      }),
    ],
    [
      "a hole correction that isn't an object",
      () => ({ corrections: { holes: { "hole:0": bad(5) } } }),
    ],
    [
      "a hole correction with one bad field",
      () => ({
        corrections: { holes: { "hole:0": bad({ par: 4, yards: 3 }) } },
      }),
    ],
    ["excluding an unknown tee", () => ({ excludeTees: ["tee:9"] })],
    [
      "metadata for a tee that has it",
      () => ({
        teeMetadata: { "tee:0:metadata": { rating: 70, slope: 120 } },
      }),
    ],
    [
      "metadata for an unknown tee",
      () => ({
        teeMetadata: { "tee:9:metadata": { rating: 70, slope: 120 } },
      }),
    ],
    [
      "acknowledging an unknown warning",
      () => ({
        acknowledgeWarnings: ["warning:9"],
      }),
    ],
  ])("refuses %s", async (_, intent) => {
    const setup = await pausedOnPlaceholders();
    expect(await setup.resolve(intent(setup))).toEqual({
      outcome: "rejected",
      reason: "invalid_resolution",
    });
  });

  it("gives a parsed tee without metadata its Placeholder Tee's rating and slope", async () => {
    const { course, unknown, unkown, resolve } = await pausedOnPlaceholders({});
    const published = await resolve({
      acknowledgeWarnings: ["warning:0"],
      placeholderResolutions: {
        [unknown]: { kind: "map", teeId: "tee:0" },
        [unkown]: { kind: "keep" },
      },
    });
    expect(published.outcome).toBe("published");
    const tees = required(await getCourseForEdit(course.handle), "course").tees;
    expect(tees.find((tee) => tee.id === unknown)).toMatchObject({
      name: "Gold",
      rating: "68.5",
      slope: 110,
      yardages: Array(18).fill(400),
    });
  });

  async function placeholderOutcome(
    gold: Partial<Parameters<typeof parsedTee>[1]>,
    intent: (setup: Setup) => Omit<Intent, "kind">,
  ) {
    const setup = await pausedOnPlaceholders(gold);
    return setup.resolve(intent(setup));
  }

  it("asks for metadata for a tee no placeholder was mapped to", async () => {
    const outcome = await placeholderOutcome({}, ({ unknown, unkown }) => ({
      teeResolutions: { "tee:1": { kind: "new" } },
      placeholderResolutions: {
        [unknown]: { kind: "keep" },
        [unkown]: { kind: "keep" },
      },
    }));
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: {
        allowedIntents: ["resolve", "cancel"],
        prompts: [{ id: "tee:0:metadata" }, { id: "tee:0:validation" }, {}],
      },
    });
    if (outcome.outcome !== "paused") return;
    expect(outcome.import.audit).toBeUndefined();
  });

  it.each<[string, Partial<Parameters<typeof parsedTee>[1]>]>([
    ["only its rating", { slope: 125 }],
    ["only its slope", { rating: 71 }],
  ])("accepts metadata for a tee missing %s", async (_, gold) => {
    expect(
      await placeholderOutcome(gold, () => ({
        teeMetadata: { "tee:0:metadata": { rating: 71, slope: 125 } },
      })),
    ).toMatchObject({ outcome: "paused" });
  });

  it("refuses metadata for an unknown tee while another tee lacks it", async () => {
    expect(
      await placeholderOutcome({}, () => ({
        teeMetadata: { "tee:9:metadata": { rating: 71, slope: 125 } },
      })),
    ).toEqual({ outcome: "rejected", reason: "invalid_resolution" });
  });

  it("asks again for warnings after a tee is excluded", async () => {
    expect(
      await placeholderOutcome({ rating: 71, slope: 125 }, () => ({
        excludeTees: ["tee:1"],
        acknowledgeWarnings: ["warning:0"],
      })),
    ).toMatchObject({
      outcome: "paused",
      import: {
        prompts: expect.arrayContaining([
          expect.objectContaining({ kind: "warning_acknowledgement" }),
        ]),
      },
    });
  });
});
