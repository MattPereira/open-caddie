import { afterEach, beforeEach, vi } from "vitest";

import { HOLE_COUNT } from "@/modules/courses";
import {
  createRoundScorecardImport,
  getRoundById,
  type RoundScorecardImportDependencies,
} from "../server";

type ParseImage = RoundScorecardImportDependencies["parseImage"];
export type ParsedCard = Awaited<ReturnType<ParseImage>>["parsed"];
export type ParsedHole = ParsedCard["rounds"][number]["holes"][number];
type EventRef = { kind: "tournament" | "match"; id: number };

export const IMAGE_URL =
  "https://example.public.blob.vercel-storage.com/round-scorecards/card.jpg";

/** Every hole of a card, filled in by `hole(n)`. */
export function cardHoles(hole: (n: number) => Omit<ParsedHole, "hole">) {
  return Array.from({ length: HOLE_COUNT }, (_, index) => ({
    hole: index + 1,
    ...hole(index + 1),
  }));
}

/** Reads back every selected Round with a 4 on each hole. */
export function allFours(
  context: Parameters<ParseImage>[2],
): Awaited<ReturnType<ParseImage>> {
  return {
    parsed: {
      rounds: context.rounds.map(({ roundId }) => ({
        roundId,
        holes: cardHoles(() => ({ strokes: 4 })),
      })),
    },
    sumChecks: [],
  };
}

export function cardFor(
  roundIds: (number | string)[],
  { imageUrl = IMAGE_URL, notes }: { imageUrl?: string; notes?: string } = {},
) {
  const formData = new FormData();
  formData.set("scorecardImgUrl", imageUrl);
  if (notes !== undefined) formData.set("additionalContext", notes);
  for (const roundId of roundIds) formData.append("roundId", String(roundId));
  return formData;
}

/**
 * Stubs the image fetch for each test (a JPEG of bytes 1, 2, 3 unless
 * `respond` says otherwise) and builds an import whose parser is a spy that
 * reads the card with `parse`, all fours by default.
 */
export function scorecardImportHarness() {
  let respond: () => Promise<Response> = async () =>
    new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-type": "image/jpeg" },
    });
  const parseImage = vi.fn<ParseImage>();

  beforeEach(() => {
    parseImage.mockReset();
    parseImage.mockImplementation(async (_image, _type, context) =>
      allFours(context),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(() => respond()),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    respond = async () =>
      new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "image/jpeg" },
      });
  });

  const imports = createRoundScorecardImport({ parseImage });

  return {
    parseImage,
    /** Replaces the image fetch for the rest of the test. */
    respondWith(next: () => Promise<Response>) {
      respond = next;
    },
    /** Has the parser read the card as `parsed` for the rest of the test. */
    readCardAs(parsed: ParsedCard) {
      parseImage.mockImplementation(async () => ({ parsed, sumChecks: [] }));
    },
    importCard(playerId: string, event: EventRef, formData: FormData) {
      return imports.importRoundScorecard({
        playerId,
        eventKind: event.kind,
        eventId: event.id,
        formData,
      });
    },
    importAs(playerId: string, event: EventRef, roundIds: number[]) {
      return imports.importRoundScorecard({
        playerId,
        eventKind: event.kind,
        eventId: event.id,
        formData: cardFor(roundIds),
      });
    },
  };
}

export async function holesOf(roundId: number) {
  const round = await getRoundById(roundId);
  return (round?.scores ?? [])
    .filter((score) => score.strokes != null || score.putts != null)
    .map(({ hole, strokes, putts }) => ({ hole, strokes, putts }));
}

export async function strokesOf(roundId: number) {
  return (await holesOf(roundId)).filter((score) => score.strokes != null)
    .length;
}
