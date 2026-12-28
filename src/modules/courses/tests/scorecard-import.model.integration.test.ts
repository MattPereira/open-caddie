import { customProvider } from "ai";
import { MockLanguageModelV3 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { del } from "@/test/mocks/blob";
import { createFixtures } from "@/test/fixtures";
import { courseScorecardImporter, getCourseForEdit } from "../server";
import { importActors } from "./scorecard-import-fixtures";

const BLOB = "https://abc.public.blob.vercel-storage.com/courses";

const PARS_WITH_UNEVEN_NINES = [...Array<number>(17).fill(4), 5];

function card() {
  return {
    tees: [
      {
        name: "Blue",
        color: " Navy ",
        rating: 71.2,
        slope: 128,
        yardages: [...Array<number>(17).fill(400), 500],
        printedOutYards: 3600,
        printedInYards: 3700,
        printedTotalYards: 7300,
      },
    ],
    holes: PARS_WITH_UNEVEN_NINES.map((par, index) => ({
      hole: index + 1,
      par,
      handicap: index + 1,
    })),
    printedOutPar: 36,
    printedInPar: 37,
    printedTotalPar: 73,
  };
}

type Card = ReturnType<typeof card>;

describe("Course Scorecard Import, through the model", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);
  const modelIds: string[] = [];
  let reply: Card;
  let respond: () => Promise<Response>;
  const model = new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(reply) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: 1,
          noCache: 1,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });

  beforeEach(() => {
    model.doGenerateCalls.length = 0;
    modelIds.length = 0;
    reply = card();
    respond = async () =>
      new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "image/png ; charset=binary" },
      });
    vi.stubGlobal(
      "AI_SDK_DEFAULT_PROVIDER",
      customProvider({
        fallbackProvider: {
          languageModel: (id: string) => {
            modelIds.push(id);
            return model;
          },
        } as never,
      }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(() => respond()),
    );
  });

  function start(image = `${BLOB}/${run.tag}.png`) {
    return courseScorecardImporter.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Model ${crypto.randomUUID()}` },
      stagedScorecardImageHandle: image,
    });
  }

  function imagePart() {
    const [call] = model.doGenerateCalls;
    const message = call.prompt.find((entry) => entry.role === "user");
    const parts = message?.content as {
      type: string;
      mediaType?: string;
      data?: unknown;
    }[];
    return parts.find((part) => part.type === "file");
  }

  it("never fetches or deletes an image from outside our Course uploads", async () => {
    const outside = "https://example.com/courses/card.png";
    const paused = await start(outside);
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    expect(paused.import.allowedIntents).toContain("retry_parsing");
    expect(fetch).not.toHaveBeenCalled();
    await courseScorecardImporter.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: { kind: "cancel" },
    });
    expect(del).not.toHaveBeenCalled();
  });

  it("publishes a clean card read from the fetched image", async () => {
    const outcome = await start();

    expect(fetch).toHaveBeenCalledWith(`${BLOB}/${run.tag}.png`);
    expect(modelIds).toEqual(["google/gemini-3.1-flash-lite"]);
    const image = required(imagePart(), "image part");
    expect(image.mediaType).toBe("image/png");
    expect([...(image.data as Uint8Array)]).toEqual([1, 2, 3]);
    expect(outcome.outcome).toBe("published");
    if (outcome.outcome !== "published") return;
    expect(outcome.import.audit).toMatchObject({
      parserModel: "google/gemini-3.1-flash-lite",
      warnings: [],
    });
    const stored = required(await getCourseForEdit(outcome.handle), "course");
    expect(stored.tees[0]).toMatchObject({ name: "Blue", color: "navy" });
  });

  it("reads an image served without a type as WebP", async () => {
    respond = async () => {
      const response = new Response(new Uint8Array([1]));
      response.headers.delete("content-type");
      return response;
    };
    await start();
    expect(imagePart()?.mediaType).toBe("image/webp");
  });

  it.each([
    ["is refused", async () => new Response(null, { status: 404 })],
    [
      "can't be reached",
      async (): Promise<Response> => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("pauses for a retry when the image %s", async (_, failure) => {
    respond = failure;
    const outcome = await start();
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: { allowedIntents: expect.arrayContaining(["retry_parsing"]) },
    });
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("asks to acknowledge each printed total that differs from the sum", async () => {
    reply = {
      ...card(),
      printedOutPar: 35,
      printedInPar: 38,
      printedTotalPar: 72,
      tees: [
        {
          ...card().tees[0],
          printedOutYards: 3601,
          printedInYards: 3699,
          printedTotalYards: 7301,
        },
      ],
    };
    const outcome = await start();
    expect(outcome.outcome).toBe("paused");
    if (outcome.outcome !== "paused") return;
    expect(outcome.import.prompts.map((prompt) => prompt.kind)).toEqual(
      Array(6).fill("warning_acknowledgement"),
    );
    expect(
      outcome.import.prompts.map((prompt) =>
        prompt.kind === "warning_acknowledgement" ? prompt.warning : null,
      ),
    ).toEqual([
      "par OUT: summed 36 vs printed 35",
      "par IN: summed 37 vs printed 38",
      "par TOT: summed 73 vs printed 72",
      "Blue OUT yards: summed 3600 vs printed 3601",
      "Blue IN yards: summed 3700 vs printed 3699",
      "Blue TOT yards: summed 7300 vs printed 7301",
    ]);
  });

  it("warns, sorted, about handicaps that aren't 1 through 18 once each", async () => {
    reply = {
      ...card(),
      holes: card().holes.map((hole) =>
        hole.hole === 18 ? { ...hole, handicap: 1 } : hole,
      ),
    };
    const outcome = await start();
    expect(outcome.outcome).toBe("paused");
    if (outcome.outcome !== "paused") return;
    expect(outcome.import.prompts).toContainEqual({
      id: "warning:0",
      kind: "warning_acknowledgement",
      warning:
        "handicap not 1-18 unique: got [1,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17]",
    });
  });

  it("publishes handicaps 1 through 18 in any order without a warning", async () => {
    reply = {
      ...card(),
      holes: card().holes.map((hole) => ({
        ...hole,
        handicap: 19 - hole.hole,
      })),
    };
    expect((await start()).outcome).toBe("published");
  });

  it("asks an existing course to acknowledge only the tees' totals", async () => {
    const { course } = await fixtures.course({
      name: `Model Existing ${crypto.randomUUID()}`,
    });
    reply = {
      ...card(),
      printedOutPar: 35,
      tees: [
        {
          ...card().tees[0],
          printedOutYards: 3601,
          printedInYards: 3699,
          printedTotalYards: 7301,
        },
      ],
    };
    const outcome = await courseScorecardImporter.start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: course.id },
      stagedScorecardImageHandle: `${BLOB}/existing-${run.tag}.png`,
    });
    expect(outcome).toMatchObject({
      outcome: "paused",
      import: {
        prompts: [
          {
            id: "warning:1",
            kind: "warning_acknowledgement",
            warning: "Blue OUT yards: summed 3600 vs printed 3601",
          },
          {
            id: "warning:2",
            kind: "warning_acknowledgement",
            warning: "Blue IN yards: summed 3700 vs printed 3699",
          },
          {
            id: "warning:3",
            kind: "warning_acknowledgement",
            warning: "Blue TOT yards: summed 7300 vs printed 7301",
          },
        ],
      },
    });
  });

  const [tee] = card().tees;
  const holes = card().holes;
  const withFirstHole = (change: object) => ({
    holes: [{ ...holes[0], ...change }, ...holes.slice(1)],
  });

  it.each([
    ["no tees", { tees: [] }],
    ["17 holes", { holes: holes.slice(1) }],
    ["hole 0", withFirstHole({ hole: 0 })],
    ["hole 19", withFirstHole({ hole: 19 })],
    ["par 2", withFirstHole({ par: 2 })],
    ["par 7", withFirstHole({ par: 7 })],
    ["handicap 0", withFirstHole({ handicap: 0 })],
    ["handicap 19", withFirstHole({ handicap: 19 })],
    ["17 yardages", { tees: [{ ...tee, yardages: tee.yardages.slice(1) }] }],
    ["a fractional slope", { tees: [{ ...tee, slope: 120.5 }] }],
    ["a 31-character color", { tees: [{ ...tee, color: "x".repeat(31) }] }],
  ])("pauses for a retry when the model reads %s", async (_, change) => {
    reply = { ...card(), ...change };
    expect(await start()).toMatchObject({
      outcome: "paused",
      import: { allowedIntents: expect.arrayContaining(["retry_parsing"]) },
    });
  });

  it("deletes a cancelled import's staged image from blob storage", async () => {
    reply = { ...card(), printedOutPar: 35 };
    const image = `${BLOB}/cancelled-${run.tag}.png`;
    const paused = await start(image);
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    await courseScorecardImporter.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: { kind: "cancel" },
    });
    expect(del).toHaveBeenCalledWith(image);
  });
});
