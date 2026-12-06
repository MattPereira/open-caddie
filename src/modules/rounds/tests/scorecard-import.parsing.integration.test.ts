import { describe, expect, it, vi } from "vitest";

import { createFixtures, fixturePar } from "@/test/fixtures";
import {
  cardHoles,
  holesOf,
  scorecardImportHarness,
  strokesOf,
} from "./scorecard-import-fixtures";

describe("Round Scorecard Import parsing", () => {
  const fixtures = createFixtures();
  const { importAs, parseImage, readCardAs, respondWith } =
    scorecardImportHarness();

  async function pairedEntrants() {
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
    return {
      event: { kind: "tournament" as const, id: t.tournament.id },
      alpha,
      bravo,
    };
  }

  it("hands the parser the image, the players in the order picked, and the course's holes", async () => {
    const { event, alpha, bravo } = await pairedEntrants();
    respondWith(
      async () =>
        new Response(new Uint8Array([7, 8, 9]), {
          headers: { "content-type": "image/png ; charset=binary" },
        }),
    );

    await importAs(alpha.player.id, event, [bravo.round.id, alpha.round.id]);

    const [image, mediaType, context] = parseImage.mock.calls[0];
    expect([...image]).toEqual([7, 8, 9]);
    expect(mediaType).toBe("image/png");
    expect(context.rounds).toEqual([
      { roundId: bravo.round.id, name: "Bea Bravo", order: 1 },
      { roundId: alpha.round.id, name: "Al Alpha", order: 2 },
    ]);
    expect(context.holes).toEqual(
      Array.from({ length: 18 }, (_, index) => ({
        hole: index + 1,
        par: fixturePar(index + 1),
      })),
    );
  });

  it.each([
    [
      "a missing image",
      async () =>
        new Response(new Uint8Array([1]), {
          status: 404,
          headers: { "content-type": "image/png" },
        }),
    ],
    [
      "a file that isn't an image",
      async () =>
        new Response("<html></html>", {
          headers: { "content-type": "text/html" },
        }),
    ],
    ["a file with no type", async () => new Response(new Uint8Array([1]))],
    [
      "a failed fetch",
      async (): Promise<Response> => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("refuses %s without parsing", async (_, respond) => {
    const { event, alpha } = await pairedEntrants();
    respondWith(respond);

    expect(await importAs(alpha.player.id, event, [alpha.round.id])).toEqual({
      ok: false,
      error: "Could not retrieve the scorecard image. Please upload it again.",
    });
    expect(parseImage).not.toHaveBeenCalled();
  });

  it("reports a parser failure and writes nothing", async () => {
    const { event, alpha } = await pairedEntrants();
    vi.spyOn(console, "error").mockImplementation(() => {});
    parseImage.mockRejectedValue(new Error("model unavailable"));

    expect(await importAs(alpha.player.id, event, [alpha.round.id])).toEqual({
      ok: false,
      error:
        "Could not parse that scorecard. Try a clearer image or add notes.",
    });
    expect(await strokesOf(alpha.round.id)).toBe(0);
  });

  const fours = cardHoles(() => ({ strokes: 4 }));

  it.each([
    [
      "an unpicked player",
      (picked: number, unpicked: number) => [
        { roundId: picked, holes: fours },
        { roundId: unpicked, holes: fours },
      ],
      "The scorecard parser returned an unexpected player.",
    ],
    [
      "a player twice",
      (picked: number) => [
        { roundId: picked, holes: fours },
        { roundId: picked, holes: fours },
      ],
      "The scorecard parser returned a player more than once.",
    ],
    [
      "two holes swapped",
      (picked: number) => [
        { roundId: picked, holes: [fours[1], fours[0], ...fours.slice(2)] },
      ],
      "The scorecard parser returned holes out of order.",
    ],
  ])(
    "refuses a card read with %s, writing nothing",
    async (_, rounds, error) => {
      const { event, alpha, bravo } = await pairedEntrants();
      readCardAs({ rounds: rounds(alpha.round.id, bravo.round.id) });

      expect(await importAs(alpha.player.id, event, [alpha.round.id])).toEqual({
        ok: false,
        error,
      });
      expect(await strokesOf(alpha.round.id)).toBe(0);
      expect(await strokesOf(bravo.round.id)).toBe(0);
    },
  );

  it("leaves a blank hole as it was, and keeps live putts the card doesn't record", async () => {
    const { event, alpha } = await pairedEntrants();
    await fixtures.scores(alpha.round.id, [
      { hole: 1, strokes: 5, putts: 2 },
      { hole: 2, strokes: 6, putts: 1 },
    ]);
    readCardAs({
      rounds: [
        {
          roundId: alpha.round.id,
          holes: cardHoles((hole) => {
            if (hole === 1) return { strokes: null };
            if (hole === 2) return { strokes: 4, putts: null };
            if (hole === 3) return { strokes: 3, putts: 1 };
            return { strokes: 4 };
          }),
        },
      ],
    });

    expect(
      await importAs(alpha.player.id, event, [alpha.round.id]),
    ).toMatchObject({ ok: true });
    expect((await holesOf(alpha.round.id)).slice(0, 4)).toEqual([
      { hole: 1, strokes: 5, putts: 2 },
      { hole: 2, strokes: 4, putts: 1 },
      { hole: 3, strokes: 3, putts: 1 },
      { hole: 4, strokes: 4, putts: null },
    ]);
  });

  it("refuses a card with no readable scores", async () => {
    const { event, alpha } = await pairedEntrants();
    readCardAs({
      rounds: [
        {
          roundId: alpha.round.id,
          holes: cardHoles(() => ({ strokes: null })),
        },
      ],
    });

    expect(await importAs(alpha.player.id, event, [alpha.round.id])).toEqual({
      ok: false,
      error: "No readable scores were found on that scorecard.",
    });
  });

  it("refuses a card read with a score out of range, writing nothing", async () => {
    const { event, alpha } = await pairedEntrants();
    readCardAs({
      rounds: [
        {
          roundId: alpha.round.id,
          holes: cardHoles((hole) => ({ strokes: hole === 18 ? 0 : 4 })),
        },
      ],
    });

    expect(await importAs(alpha.player.id, event, [alpha.round.id])).toEqual({
      ok: false,
      error: "Parsed score is out of allowed range.",
    });
    expect(await strokesOf(alpha.round.id)).toBe(0);
  });
});
