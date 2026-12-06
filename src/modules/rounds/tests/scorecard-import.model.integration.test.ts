import { customProvider } from "ai";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFixtures, fixturePar } from "@/test/fixtures";
import { roundScorecardImports } from "../server";
import {
  cardFor,
  cardHoles,
  holesOf,
  strokesOf,
} from "./scorecard-import-fixtures";

type Reply = { rounds: unknown[] };

// The production import, with the model swapped out: string model ids resolve
// through AI_SDK_DEFAULT_PROVIDER, so the real prompt, schema and parse run.
describe("Round Scorecard Import, through the model", () => {
  const fixtures = createFixtures();
  let reply: (roundIds: number[]) => Reply;
  const model = new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(reply(pickedIds)) }],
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
  let pickedIds: number[] = [];

  beforeEach(() => {
    model.doGenerateCalls.length = 0;
    reply = (ids) => ({
      rounds: ids.map((roundId) => ({
        roundId,
        holes: cardHoles(() => ({ strokes: 5 })),
      })),
    });
    globalThis.AI_SDK_DEFAULT_PROVIDER = customProvider({
      fallbackProvider: { languageModel: () => model } as never,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array([1, 2, 3]), {
            headers: { "content-type": "image/jpeg" },
          }),
      ),
    );
  });

  afterEach(() => {
    globalThis.AI_SDK_DEFAULT_PROVIDER = undefined;
    vi.unstubAllGlobals();
  });

  async function entrants() {
    const t = await fixtures.tournament();
    const alpha = await fixtures.tournamentPlayer(
      t,
      await fixtures.player({ firstName: "Al", lastName: "Alpha" }),
    );
    const bravo = await fixtures.tournamentPlayer(
      t,
      await fixtures.player({ firstName: "Bea", lastName: "Bravo" }),
    );
    await fixtures.pairing(t.tournament.id, [alpha.round.id, bravo.round.id]);
    return { tournamentId: t.tournament.id, alpha, bravo };
  }

  function importAs(
    playerId: string,
    tournamentId: number,
    roundIds: number[],
    notes?: string,
  ) {
    pickedIds = roundIds;
    return roundScorecardImports.importRoundScorecard({
      playerId,
      eventKind: "tournament",
      eventId: tournamentId,
      formData: cardFor(roundIds, { notes }),
    });
  }

  function promptText() {
    const [call] = model.doGenerateCalls;
    const message = call.prompt.find((entry) => entry.role === "user");
    const parts = message?.content as { type: string; text?: string }[];
    return parts.find((part) => part.type === "text")?.text ?? "";
  }

  function promptContext() {
    return JSON.parse(promptText().match(/\{[\s\S]*\n\}/)?.[0] ?? "null");
  }

  it("shows the model the picked players in order, the course's holes and the trimmed notes", async () => {
    const { tournamentId, alpha, bravo } = await entrants();

    await importAs(
      alpha.player.id,
      tournamentId,
      [bravo.round.id, alpha.round.id],
      "  Bea is the top row  ",
    );

    expect(promptContext()).toEqual({
      players: [
        { roundId: bravo.round.id, name: "Bea Bravo", order: 1 },
        { roundId: alpha.round.id, name: "Al Alpha", order: 2 },
      ],
      holes: Array.from({ length: 18 }, (_, index) => ({
        hole: index + 1,
        par: fixturePar(index + 1),
      })),
      additionalContext: "Bea is the top row",
    });
    const [call] = model.doGenerateCalls;
    expect(call.prompt[0]).toMatchObject({
      role: "system",
      content: expect.stringContaining("handwritten golf scores"),
    });
  });

  it("leaves notes out of the prompt when there are none", async () => {
    const { tournamentId, alpha } = await entrants();

    await importAs(alpha.player.id, tournamentId, [alpha.round.id]);

    expect(promptContext()).not.toHaveProperty("additionalContext");
  });

  it("records the scores the model reads", async () => {
    const { tournamentId, alpha } = await entrants();

    expect(
      await importAs(alpha.player.id, tournamentId, [alpha.round.id]),
    ).toMatchObject({ ok: true });
    expect(await holesOf(alpha.round.id)).toEqual(
      cardHoles(() => ({ strokes: 5, putts: null })),
    );
  });

  it.each([
    ["17 holes", { holes: cardHoles(() => ({ strokes: 5 })).slice(1) }],
    [
      "a hole numbered 19",
      {
        holes: cardHoles(() => ({ strokes: 5 })).map((hole) =>
          hole.hole === 18 ? { ...hole, hole: 19 } : hole,
        ),
      },
    ],
    ["a score of 0", { holes: cardHoles(() => ({ strokes: 0 })) }],
    ["negative putts", { holes: cardHoles(() => ({ strokes: 5, putts: -1 })) }],
    [
      "a printed total of 0",
      { holes: cardHoles(() => ({ strokes: 5 })), printedTotalStrokes: 0 },
    ],
    [
      "a fractional Round id",
      { roundId: 0.5, holes: cardHoles(() => ({ strokes: 5 })) },
    ],
  ])("refuses a model reply with %s, writing nothing", async (_, round) => {
    const { tournamentId, alpha } = await entrants();
    vi.spyOn(console, "error").mockImplementation(() => {});
    reply = ([roundId]) => ({ rounds: [{ roundId, ...round }] });

    expect(
      await importAs(alpha.player.id, tournamentId, [alpha.round.id]),
    ).toEqual({
      ok: false,
      error:
        "Could not parse that scorecard. Try a clearer image or add notes.",
    });
    expect(await strokesOf(alpha.round.id)).toBe(0);
  });

  it("refuses a model reply with no Rounds", async () => {
    const { tournamentId, alpha } = await entrants();
    vi.spyOn(console, "error").mockImplementation(() => {});
    reply = () => ({ rounds: [] });

    expect(
      await importAs(alpha.player.id, tournamentId, [alpha.round.id]),
    ).toEqual({
      ok: false,
      error:
        "Could not parse that scorecard. Try a clearer image or add notes.",
    });
  });
});
