import type { MatchFormat } from "@/db/schema";
import { HOLE_COUNT, HOLE_NUMBERS } from "@/modules/courses";
import { matchFormatPolicy } from "./formats";

/** Already-assessed Playing Handicap and recorded scores; no reader or UI types. */
export type ScoringRound = {
  id: number;
  playerId: string;
  kind: "match" | "tournament" | "casual";
  playingHandicap: number | null;
  recordedStrokesCount: number;
  scores: { hole: number; strokes: number | null }[];
};

export type ScoringHole = { hole: number; strokeIndex: number | null };

export type ScoringTeam = { id: number; rounds: ScoringRound[] };

/** Who a Side is, so views can label it without re-deriving format. */
type SideIdentity =
  | { kind: "team"; matchTeamId: number }
  | { kind: "player"; playerId: string };

type ScoredSide = {
  id: string;
  identity: SideIdentity;
  roundIds: number[];
  receivedStrokes: number;
  holesWon: number;
};

export type ScoredContest = {
  sides: ScoredSide[];
  holes: (MatchPlayHoleResult & {
    playerScores: {
      roundId: number;
      sideId: string;
      netScore: number | null;
      receivedStrokes: number;
      wonHole: boolean;
    }[];
  })[];
  finalStatus: MatchPlayStatus;
  holesCompleted: number;
  holesRemaining: number;
  state: "unstarted" | "in_progress" | "closed" | "complete";
};

type MatchPlayScoringResult =
  | { status: "unavailable"; reason: "round_count" | "teams" }
  | { status: "ready"; contests: ScoredContest[] };

export function scoreMatchPlay({
  format,
  rounds,
  teams = [],
  holes,
}: {
  format: MatchFormat;
  rounds: ScoringRound[];
  teams?: ScoringTeam[];
  holes: ScoringHole[];
}): MatchPlayScoringResult {
  const policy = matchFormatPolicy(format);
  if (format === "four_ball_match_play") {
    const eligibleSides = teams.map((team) => ({
      id: String(team.id),
      identity: { kind: "team" as const, matchTeamId: team.id },
      rounds: team.rounds.filter(isMatchPlayRound),
    }));
    if (
      eligibleSides.length !== policy.teamCount ||
      eligibleSides.some((side) => side.rounds.length !== policy.teamSize)
    ) {
      return { status: "unavailable", reason: "teams" };
    }
    return {
      status: "ready",
      contests: [scoreContest(eligibleSides, policy.allowance, holes)],
    };
  }

  const eligibleRounds = rounds.filter(isMatchPlayRound);
  if (eligibleRounds.length !== policy.playerCount) {
    return { status: "unavailable", reason: "round_count" };
  }
  const individualSides = eligibleRounds.map((round) => ({
    id: round.playerId,
    identity: { kind: "player" as const, playerId: round.playerId },
    rounds: [round],
  }));
  if (format === "three_ball_match_play") {
    return {
      status: "ready",
      contests: [
        scoreContest(
          [individualSides[0], individualSides[1]],
          policy.allowance,
          holes,
        ),
        scoreContest(
          [individualSides[0], individualSides[2]],
          policy.allowance,
          holes,
        ),
        scoreContest(
          [individualSides[1], individualSides[2]],
          policy.allowance,
          holes,
        ),
      ],
    };
  }
  return {
    status: "ready",
    contests: [scoreContest(individualSides, policy.allowance, holes)],
  };
}

export type MatchSkinHoleResult = {
  hole: number;
  strokeIndex: number | null;
  winningRoundId: number | null;
  skinsAwarded: number;
  players: {
    roundId: number;
    netScore: number | null;
    receivedStrokes: number;
  }[];
};

export type MatchSkinsResult =
  | { status: "unavailable"; reason: "players_with_scores" }
  | {
      status: "ready";
      players: {
        id: number;
        playingHandicap: number | null;
        receivedStrokes: number;
        skinsWon: number;
      }[];
      holes: MatchSkinHoleResult[];
    };

export function scoreMatchSkins(
  rounds: ScoringRound[],
  holes: ScoringHole[],
): MatchSkinsResult {
  const eligibleRounds = rounds.filter(isMatchPlayRound);
  if (
    eligibleRounds.filter((round) => round.recordedStrokesCount > 0).length < 2
  )
    return { status: "unavailable", reason: "players_with_scores" };

  const players = eligibleRounds.map((round) => ({
    id: round.id,
    playingHandicap: round.playingHandicap,
    receivedStrokes: 0,
    skinsWon: 0,
  }));
  const playersById = new Map(players.map((player) => [player.id, player]));
  const result = evaluateMatchPlay(
    eligibleRounds.map((round) => ({
      id: round.id,
      players: [toPlayer(round, holes)],
    })),
  );
  const holeResults: MatchSkinHoleResult[] = [];
  let pendingSkins = 1;

  // Reuses the Match Play evaluator with each Round as its own Side, so Side ids
  // here are Round ids.
  for (const hole of result.holes) {
    const isCompleteHole = hole.sides.every(
      (sideResult) => sideResult.netScore != null,
    );
    const winningPlayer =
      // Stryker disable next-line ConditionalExpression: Number(null) is 0 and Round ids are positive serials, so no player matches
      hole.winningSideId == null
        ? undefined
        : playersById.get(Number(hole.winningSideId));
    holeResults.push({
      hole: hole.hole,
      strokeIndex: hole.strokeIndex,
      winningRoundId:
        hole.winningSideId == null ? null : Number(hole.winningSideId),
      skinsAwarded: winningPlayer == null ? 0 : pendingSkins,
      players: hole.sides.map((sideResult) => ({
        roundId: Number(sideResult.sideId),
        netScore: sideResult.netScore,
        receivedStrokes: sideResult.receivedStrokes,
      })),
    });
    for (const sideResult of hole.sides) {
      const player = playersById.get(Number(sideResult.sideId));
      // Stryker disable next-line ConditionalExpression: every Side id is an eligible Round id, so the player is always found
      if (player) player.receivedStrokes += sideResult.receivedStrokes;
    }
    if (winningPlayer == null) {
      if (isCompleteHole) pendingSkins += 1;
      continue;
    }
    winningPlayer.skinsWon += pendingSkins;
    pendingSkins = 1;
  }
  return { status: "ready", players, holes: holeResults };
}

function isMatchPlayRound(round: ScoringRound) {
  return round.kind === "match";
}

function toPlayer(round: ScoringRound, holes: ScoringHole[]): MatchPlayPlayer {
  const scoresByHole = new Map(
    round.scores.map((score) => [score.hole, score]),
  );
  return {
    id: round.id,
    playingHandicap: round.playingHandicap,
    scores: holes.map((hole) => ({
      hole: hole.hole,
      strokeIndex: hole.strokeIndex ?? null,
      strokes: scoresByHole.get(hole.hole)?.strokes ?? null,
    })),
  };
}

function scoreContest(
  sides: { id: string; identity: SideIdentity; rounds: ScoringRound[] }[],
  allowance: number,
  courseHoles: ScoringHole[],
): ScoredContest {
  const result = evaluateMatchPlay(
    sides.map((side) => ({
      id: side.id,
      players: side.rounds.map((round) => toPlayer(round, courseHoles)),
    })),
    { allowance },
  );
  const holes = result.holes.map((hole) => ({
    ...hole,
    playerScores: sides.flatMap((side) => {
      const sideResult = hole.sides.find(
        (candidate) => candidate.sideId === side.id,
      );
      const winningRoundId =
        hole.winningSideId === side.id
          ? // Stryker disable next-line OptionalChaining: every Side has a hole result, and the winning Side has a player with its net score
            (sideResult?.players.find(
              (player) =>
                // Stryker disable next-line ConditionalExpression: the winning Side's net score is non-null, so a null player score never equals it
                player.netScore != null &&
                player.netScore === sideResult.netScore,
            )?.playerId ?? null)
          : null;
      return side.rounds.map((round) => {
        // Stryker disable next-line OptionalChaining: every Side has a hole result
        const player = sideResult?.players.find(
          (candidate) => candidate.playerId === round.id,
        );
        return {
          roundId: round.id,
          sideId: side.id,
          // Stryker disable next-line OptionalChaining: every Round of a Side has a player result
          netScore: player?.netScore ?? null,
          // Stryker disable next-line OptionalChaining: every Round of a Side has a player result
          receivedStrokes: player?.receivedStrokes ?? 0,
          wonHole: round.id === winningRoundId,
        };
      });
    }),
  }));
  const holesCompleted = holes.filter((hole) =>
    hole.sides.every((side) => side.netScore != null),
  ).length;
  const holesRemaining = HOLE_COUNT - holesCompleted;
  return {
    sides: sides.map((side) => ({
      id: side.id,
      identity: side.identity,
      roundIds: side.rounds.map((round) => round.id),
      receivedStrokes: holes.reduce(
        (sum, hole) =>
          sum +
          // Stryker disable next-line OptionalChaining: every Side has a hole result
          (hole.sides.find((candidate) => candidate.sideId === side.id)
            ?.receivedStrokes ?? 0),
        0,
      ),
      holesWon: holes.filter((hole) => hole.winningSideId === side.id).length,
    })),
    holes,
    finalStatus: result.finalStatus,
    holesCompleted,
    holesRemaining,
    // Preserve the current projection; freezing the first close-out is a separate fix.
    state:
      holesCompleted === 0
        ? "unstarted"
        : holesRemaining === 0
          ? "complete"
          : result.finalStatus.holesUp > holesRemaining
            ? "closed"
            : "in_progress",
  };
}

type MatchPlayPlayer = {
  id: string | number;
  playingHandicap: number | null;
  scores: {
    hole: number;
    strokeIndex: number | null;
    strokes: number | null;
  }[];
};

type MatchPlaySide = {
  id: string | number;
  players: MatchPlayPlayer[];
};

type MatchPlaySideHoleResult = {
  sideId: MatchPlaySide["id"];
  grossScore: number | null;
  receivedStrokes: number;
  netScore: number | null;
  players: MatchPlayPlayerHoleResult[];
};

type MatchPlayPlayerHoleResult = {
  playerId: MatchPlayPlayer["id"];
  grossScore: number | null;
  receivedStrokes: number;
  netScore: number | null;
};

type MatchPlayHoleResult = {
  hole: number;
  strokeIndex: number | null;
  sides: MatchPlaySideHoleResult[];
  winningSideId: MatchPlaySide["id"] | null;
  status: MatchPlayStatus | null;
};

export type MatchPlayStatus = {
  leadingSideId: MatchPlaySide["id"] | null;
  holesUp: number;
};

type MatchPlayResult = {
  holes: MatchPlayHoleResult[];
  finalStatus: MatchPlayStatus;
};

type MatchPlayOptions = {
  allowance?: number;
};

function evaluateMatchPlay(
  sides: MatchPlaySide[],
  { allowance = 1 }: MatchPlayOptions = {},
): MatchPlayResult {
  const playerAllowances = getPlayerAllowances(sides, allowance);
  const results: MatchPlayHoleResult[] = [];
  const sideWins = new Map<MatchPlaySide["id"], number>();

  // Stryker disable next-line BlockStatement: sideWins.get(id) ?? 0 already reads a missing entry as 0
  for (const side of sides) {
    // Stryker disable next-line CallExpression: sideWins.get(id) ?? 0 already reads a missing entry as 0
    sideWins.set(side.id, 0);
  }

  for (const hole of HOLE_NUMBERS) {
    const sideResults = sides.map((side) => {
      return getSideHoleResult(side, hole, playerAllowances);
    });
    const winningSideId = getWinningSideId(sideResults);

    // Stryker disable next-line ConditionalExpression: a null key in sideWins is never read; status reads only Side ids
    if (winningSideId != null) {
      sideWins.set(winningSideId, (sideWins.get(winningSideId) ?? 0) + 1);
    }

    results.push({
      hole,
      strokeIndex:
        // Stryker disable next-line ConditionalExpression: every Side takes Stroke Indexes from the same course holes
        sideResults.find((result) => result.strokeIndex != null)?.strokeIndex ??
        null,
      sides: sideResults.map((result) => {
        return {
          sideId: result.sideId,
          grossScore: result.grossScore,
          receivedStrokes: result.receivedStrokes,
          netScore: result.netScore,
          players: result.players,
        };
      }),
      winningSideId,
      status:
        sideResults.every((result) => result.netScore != null) &&
        // Stryker disable next-line ConditionalExpression: only Skins evaluates more than 2 Sides, and it never exposes a hole status
        sides.length === 2
          ? getStatus(sides, sideWins)
          : null,
    });
  }

  return {
    holes: results,
    finalStatus: getStatus(sides, sideWins),
  };
}

function getPlayerAllowances(sides: MatchPlaySide[], allowance: number) {
  const players = sides.flatMap((side) => side.players);
  // Stryker disable next-line ConditionalExpression: Sides always have players, and with none Math.min() and an empty map give the same empty result
  if (players.length === 0) return new Map<MatchPlayPlayer["id"], number>();

  const lowestHandicap = Math.min(
    ...players.map((player) => player.playingHandicap ?? 0),
  );

  return new Map(
    players.map((player) => [
      player.id,
      Math.max(
        0,
        Math.round(
          ((player.playingHandicap ?? 0) - lowestHandicap) * allowance,
        ),
      ),
    ]),
  );
}

function getSideHoleResult(
  side: MatchPlaySide,
  hole: number,
  playerAllowances: Map<MatchPlayPlayer["id"], number>,
) {
  const playerResults = side.players.map((player) => {
    const score = player.scores.find((candidate) => candidate.hole === hole);
    const grossScore = score?.strokes ?? null;
    const receivedStrokes = getReceivedStrokesOnHole({
      totalReceivedStrokes: playerAllowances.get(player.id) ?? 0,
      strokeIndex: score?.strokeIndex ?? null,
    });

    return {
      playerId: player.id,
      strokeIndex: score?.strokeIndex ?? null,
      grossScore,
      receivedStrokes,
      netScore: grossScore == null ? null : grossScore - receivedStrokes,
    };
  });
  const completeResults = playerResults.filter(
    (result): result is typeof result & { netScore: number } => {
      return result.netScore != null;
    },
  );
  const bestResult =
    completeResults.length === 0
      ? null
      : completeResults.reduce((best, result) => {
          return result.netScore < best.netScore ? result : best;
        });

  return {
    sideId: side.id,
    // Stryker disable next-line OptionalChaining: a Side always has at least one player
    strokeIndex: playerResults[0]?.strokeIndex ?? null,
    grossScore: bestResult?.grossScore ?? null,
    receivedStrokes: bestResult?.receivedStrokes ?? 0,
    netScore: bestResult?.netScore ?? null,
    players: playerResults.map(
      ({ playerId, grossScore, receivedStrokes, netScore }) => ({
        playerId,
        grossScore,
        receivedStrokes,
        netScore,
      }),
    ),
  };
}

function getReceivedStrokesOnHole({
  totalReceivedStrokes,
  strokeIndex,
}: {
  totalReceivedStrokes: number;
  strokeIndex: number | null;
}) {
  // Stryker disable next-line ConditionalExpression,EqualityOperator: totals are clamped at 0 and Stroke Index starts at 1, so 0 strokes gives 0 on every hole
  if (strokeIndex == null || totalReceivedStrokes <= 0) return 0;

  return (
    Math.floor(totalReceivedStrokes / HOLE_COUNT) +
    (strokeIndex <= totalReceivedStrokes % HOLE_COUNT ? 1 : 0)
  );
}

function getWinningSideId(results: MatchPlaySideHoleResult[]) {
  if (results.some((result) => result.netScore == null)) return null;

  const lowestScore = Math.min(
    ...results.map((result) => result.netScore ?? 0),
  );
  const lowSides = results.filter((result) => result.netScore === lowestScore);

  return lowSides.length === 1 ? lowSides[0].sideId : null;
}

function getStatus(
  sides: MatchPlaySide[],
  wins: Map<MatchPlaySide["id"], number>,
) {
  // Stryker disable next-line ConditionalExpression,BlockStatement: scoreContest always passes 2 Sides; Skins passes more and discards the status
  if (sides.length !== 2) {
    // Stryker disable next-line ObjectLiteral: scoreContest always passes 2 Sides; Skins passes more and discards the status
    return {
      leadingSideId: null,
      holesUp: 0,
    };
  }

  const [firstSide, secondSide] = sides;
  const firstSideWins = wins.get(firstSide.id) ?? 0;
  const secondSideWins = wins.get(secondSide.id) ?? 0;
  const holesUp = Math.abs(firstSideWins - secondSideWins);

  return {
    leadingSideId:
      holesUp === 0
        ? null
        : // Stryker disable next-line EqualityOperator: reached only when holesUp is not 0, so the win counts differ
          firstSideWins > secondSideWins
          ? firstSide.id
          : secondSide.id,
    holesUp,
  };
}
