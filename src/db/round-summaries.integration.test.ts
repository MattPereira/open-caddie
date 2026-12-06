import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { roundSummaries } from "@/db/schema";
import { HOLE_NUMBERS } from "@/modules/courses";
import { createFixtures } from "@/test/fixtures";
import { scoreRound, type HoleScore } from "@/modules/rounds";

// The round_summaries view scores Rounds in SQL for the reads that filter and
// rank many Rounds; scoreRound scores them everywhere else. This pins the two
// to the same rules.
describe("round_summaries parity with scoreRound", () => {
  const fixtures = createFixtures();

  const cards: Record<string, HoleScore[]> = {
    "no scores": [],
    "the front nine": HOLE_NUMBERS.slice(0, 9).map((hole) => ({
      hole,
      strokes: 5,
      putts: 2,
    })),
    "17 holes": HOLE_NUMBERS.slice(0, 17).map((hole) => ({
      hole,
      strokes: 4,
      putts: 2,
    })),
    "all 18 with every putt": HOLE_NUMBERS.map((hole) => ({
      hole,
      strokes: 3 + (hole % 3),
      putts: hole % 3,
    })),
    "all 18 with putts missing": HOLE_NUMBERS.map((hole) => ({
      hole,
      strokes: 4,
      putts: hole > 15 ? null : 2,
    })),
  };

  it.each(Object.entries(cards))(
    "agrees on totals, counts and completeness for %s",
    async (_, scores) => {
      const round = await fixtures.casualRound();
      if (scores.length > 0) await fixtures.scores(round.id, scores);

      const [view] = await db
        .select({
          totalStrokes: roundSummaries.totalStrokes,
          totalPutts: roundSummaries.totalPutts,
          recordedStrokesCount: roundSummaries.recordedStrokesCount,
          recordedPuttsCount: roundSummaries.recordedPuttsCount,
          isComplete: roundSummaries.isComplete,
          hasAllPutts: roundSummaries.hasAllPutts,
        })
        .from(roundSummaries)
        .where(eq(roundSummaries.roundId, round.id));

      const scored = scoreRound({
        scores,
        slope: 113,
        source: { kind: "casual" },
      });
      expect(view).toEqual({
        totalStrokes: scored.totalStrokes,
        totalPutts: scored.totalPutts,
        recordedStrokesCount: scored.recordedStrokesCount,
        recordedPuttsCount: scored.recordedPuttsCount,
        isComplete: scored.isComplete,
        hasAllPutts: scored.hasAllPutts,
      });
    },
  );
});
