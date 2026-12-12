import { eq, inArray } from "drizzle-orm";

import { db, type Transaction } from "@/db";
import {
  matches,
  matchTeamMembers,
  matchTeams,
  rounds,
  users,
  type MatchFormat,
} from "@/db/schema";
import { getCourseIdByHandle, isTeeForCourse } from "@/modules/courses/server";
import { parseDateOnly } from "@/lib/dates";
import { pgCode } from "@/lib/pg-errors";
import {
  deleteEventRounds,
  editEvent,
  insertEventRounds,
} from "@/modules/rounds/server";
import { isPlatformAdmin } from "@/modules/players/server";
import { matchFormatPolicy } from "./formats";

// Match writes. Plain module: route actions authenticate and parse untrusted
// input, then pass the acting Player's id in (CODING_STANDARDS.md).

export type MatchWriteResult =
  | { ok: true; id?: number }
  | { ok: false; error: string };

type MatchInput = {
  /** yyyy-mm-dd */
  date: string;
  courseHandle: string;
  format: MatchFormat;
  teeId: number;
  playerIds: string[];
  teamOnePlayerIds: string[];
  teamTwoPlayerIds: string[];
};

/** Player count and Four-Ball team split are already validated. */
export type MatchCreateInput = MatchInput;

/**
 * Four-Ball teams come from `teamOneRoundIds`/`teamTwoRoundIds` when the
 * Match has its 4 Rounds, or from the team Player ids when the Roster is being
 * refilled.
 */
export type MatchUpdateInput = MatchInput & {
  id: number;
  teamOneRoundIds: number[];
  teamTwoRoundIds: number[];
};

const FOUR_BALL_POLICY = matchFormatPolicy("four_ball_match_play");

export async function createMatch(
  playerId: string,
  values: MatchCreateInput,
): Promise<MatchWriteResult> {
  const { format, teeId, playerIds, teamOnePlayerIds, teamTwoPlayerIds } =
    values;
  const courseId = await getCourseIdByHandle(values.courseHandle);
  if (!courseId) {
    return { ok: false, error: "Selected course does not exist." };
  }
  if (!(await isTeeForCourse(teeId, courseId))) {
    return { ok: false, error: "Selected tee does not belong to this course." };
  }
  if (!(await playersExist(playerIds))) {
    return {
      ok: false,
      error: "One or more selected players no longer exist.",
    };
  }

  try {
    const matchId = await db.transaction(async (tx) => {
      const [match] = await tx
        .insert(matches)
        .values({
          createdByPlayerId: playerId,
          courseId,
          date: parseDateOnly(values.date),
          format,
        })
        .returning({ id: matches.id });

      const inserted = await insertEventRounds(
        tx,
        { matchId: match.id, teeId },
        playerIds,
      );
      if (format === "four_ball_match_play") {
        const roundIdByPlayerId = new Map(
          inserted.map((r) => [r.playerId, r.id]),
        );
        await insertMatchTeams(
          tx,
          match.id,
          roundIdsFor([teamOnePlayerIds, teamTwoPlayerIds], roundIdByPlayerId),
        );
      }
      return match.id;
    });

    return { ok: true, id: matchId };
  } catch (e: unknown) {
    if (pgCode(e) === "23503") {
      return { ok: false, error: "Selected player or course does not exist." };
    }
    throw e;
  }
}

export async function updateMatch(
  playerId: string,
  values: MatchUpdateInput,
): Promise<MatchWriteResult> {
  const { id, format, teeId, playerIds } = values;
  const manage = await canManageMatch(playerId, id);
  if (!manage.ok) return manage;

  const courseId = await getCourseIdByHandle(values.courseHandle);
  if (!courseId) {
    return { ok: false, error: "Selected course does not exist." };
  }

  // Input-only checks for a possible Four-Ball refill, kept out of the
  // transaction so the Match lock is held briefly.
  const mayRefill =
    // Stryker disable next-line ConditionalExpression,LogicalOperator: running the refill checks on every edit only refuses a tee or roster the edit ignores; unspecified
    format === "four_ball_match_play" && isFourBallRoster(values);
  // Stryker disable next-line ConditionalExpression: same reason as the comment above
  if (mayRefill) {
    if (!(await isTeeForCourse(teeId, courseId))) {
      return {
        ok: false,
        error: "Selected tee does not belong to this course.",
      };
    }
    if (!(await playersExist(playerIds))) {
      return {
        ok: false,
        error: "One or more selected players no longer exist.",
      };
    }
  }

  try {
    return await editEvent({ matchId: id, teeId }, async (tx, previous) => {
      // Read under the lock: Round inserts and deletes for this Match wait
      // on it, so the Rounds can't change before the teams are written.
      const matchRounds = await tx
        .select({ id: rounds.id, playerId: rounds.playerId })
        .from(rounds)
        .where(eq(rounds.matchId, id));

      let plan: FourBallPlan | null = null;
      if (format === "four_ball_match_play") {
        plan = planFourBallTeams(values, matchRounds, mayRefill);
        if (!plan) {
          return "Four-ball match play requires 4 rounds split into 2 teams.";
        }
      } else if (matchRounds.length > matchFormatPolicy(format).playerCount) {
        return format === "singles_match_play"
          ? "Singles match play requires 2 or fewer player rounds."
          : "Three-ball match play requires 3 or fewer player rounds.";
      }

      // A course change moves the Rounds onto the submitted tee.
      if (
        // Stryker disable next-line ConditionalExpression: without a course change the submitted tee is unused, so refusing a foreign one is unspecified
        previous.courseId !== courseId &&
        !(await isTeeForCourse(teeId, courseId, tx))
      ) {
        return "Selected tee does not belong to this course.";
      }

      await tx
        .update(matches)
        .set({ courseId, date: parseDateOnly(values.date), format })
        .where(eq(matches.id, id));
      await tx.delete(matchTeams).where(eq(matchTeams.matchId, id));
      if (!plan) return null;

      let teamRoundIds: [number[], number[]];
      if ("refillPlayerIds" in plan) {
        teamRoundIds = await refillFourBallRoster(
          tx,
          { matchId: id, teeId },
          matchRounds,
          plan,
        );
      } else {
        teamRoundIds = plan.teamRoundIds;
      }
      await insertMatchTeams(tx, id, teamRoundIds);
      return null;
    });
  } catch (e: unknown) {
    if (pgCode(e) === "23503") {
      return { ok: false, error: "Selected course does not exist." };
    }
    throw e;
  }
}

export async function deleteMatch(
  playerId: string,
  id: number,
): Promise<MatchWriteResult> {
  const manage = await canManageMatch(playerId, id);
  if (!manage.ok) return manage;

  await db.transaction(async (tx) => {
    await deleteEventRounds(tx, { matchId: id });
    await tx.delete(matches).where(eq(matches.id, id));
  });
  return { ok: true };
}

/** Only the Match's creator or an admin may change the Match itself. */
async function canManageMatch(
  playerId: string,
  matchId: number,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [match] = await db
    .select({ createdByPlayerId: matches.createdByPlayerId })
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1);
  if (!match) return { ok: false, error: "Match not found." };
  if (
    match.createdByPlayerId !== playerId &&
    !(await isPlatformAdmin(playerId))
  ) {
    return { ok: false, error: "Only the match creator can edit this match." };
  }
  return { ok: true };
}

async function playersExist(playerIds: string[]) {
  // Stryker disable ObjectLiteral: the query only counts rows. A block, since next-line misses a mutant inside a method chain
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.id, playerIds));
  // Stryker restore ObjectLiteral
  return existing.length === new Set(playerIds).size;
}

/** 4 distinct players split 2 and 2, every team member among them. */
function isFourBallRoster(values: MatchInput) {
  const { playerIds, teamOnePlayerIds, teamTwoPlayerIds } = values;
  const teamPlayerIds = [...teamOnePlayerIds, ...teamTwoPlayerIds];
  return (
    playerIds.length === FOUR_BALL_POLICY.playerCount &&
    teamOnePlayerIds.length === FOUR_BALL_POLICY.teamSize &&
    teamTwoPlayerIds.length === FOUR_BALL_POLICY.teamSize &&
    new Set(teamPlayerIds).size === FOUR_BALL_POLICY.playerCount &&
    teamPlayerIds.every((u) => playerIds.includes(u))
  );
}

type FourBallPlan =
  | { teamRoundIds: [number[], number[]] }
  | { refillPlayerIds: string[]; teamPlayerIds: [string[], string[]] };

/**
 * A Match with its 4 Rounds takes teams by Round id. One with fewer is
 * refilled from the submitted roster, which must keep every current player.
 */
function planFourBallTeams(
  values: MatchUpdateInput,
  matchRounds: { id: number; playerId: string }[],
  isRoster: boolean,
): FourBallPlan | null {
  if (matchRounds.length === FOUR_BALL_POLICY.playerCount) {
    const { teamOneRoundIds, teamTwoRoundIds } = values;
    const selected = [...teamOneRoundIds, ...teamTwoRoundIds];
    const matchRoundIds = new Set(matchRounds.map((r) => r.id));
    const fits =
      teamOneRoundIds.length === FOUR_BALL_POLICY.teamSize &&
      teamTwoRoundIds.length === FOUR_BALL_POLICY.teamSize &&
      new Set(selected).size === FOUR_BALL_POLICY.playerCount &&
      selected.every((roundId) => matchRoundIds.has(roundId));
    return fits ? { teamRoundIds: [teamOneRoundIds, teamTwoRoundIds] } : null;
  }

  if (
    !isRoster ||
    !matchRounds.every((r) => values.playerIds.includes(r.playerId))
  ) {
    return null;
  }
  // Stryker disable next-line ArrowFunction: insertEventRounds skips Players who already have a Round in the event
  const playing = new Set(matchRounds.map((r) => r.playerId));
  return {
    // Stryker disable next-line MethodExpression: insertEventRounds skips Players who already have a Round in the event
    refillPlayerIds: values.playerIds.filter((u) => !playing.has(u)),
    teamPlayerIds: [values.teamOnePlayerIds, values.teamTwoPlayerIds],
  };
}

/** Adds Rounds for the roster's missing players and resolves teams to Rounds. */
async function refillFourBallRoster(
  tx: Transaction,
  event: { matchId: number; teeId: number },
  matchRounds: { id: number; playerId: string }[],
  plan: { refillPlayerIds: string[]; teamPlayerIds: [string[], string[]] },
) {
  const inserted = await insertEventRounds(tx, event, plan.refillPlayerIds);
  const roundIdByPlayerId = new Map(
    [...matchRounds, ...inserted].map((r) => [r.playerId, r.id]),
  );
  return roundIdsFor(plan.teamPlayerIds, roundIdByPlayerId);
}

function roundIdsFor(
  teamPlayerIds: [string[], string[]],
  roundIdByPlayerId: Map<string, number>,
): [number[], number[]] {
  const [one, two] = teamPlayerIds.map((playerIds) =>
    playerIds.map((playerId) => {
      const roundId = roundIdByPlayerId.get(playerId);
      // Stryker disable next-line ConditionalExpression,StringLiteral,CallExpression: unreachable from validated input; the NOT NULL constraint on match_team_members still rejects it
      if (roundId == null) throw new Error("Failed to create match teams.");
      return roundId;
    }),
  );
  return [one, two];
}

async function insertMatchTeams(
  tx: Transaction,
  matchId: number,
  teamRoundIds: [number[], number[]],
) {
  const inserted = await tx
    .insert(matchTeams)
    .values([
      { matchId, name: "Team A", sortOrder: 0 },
      { matchId, name: "Team B", sortOrder: 1 },
    ])
    .returning({ id: matchTeams.id, sortOrder: matchTeams.sortOrder });
  const teamIdBySortOrder = new Map(inserted.map((t) => [t.sortOrder, t.id]));

  await tx.insert(matchTeamMembers).values(
    teamRoundIds.flatMap((roundIds, index) => {
      const matchTeamId = teamIdBySortOrder.get(index);
      // Stryker disable next-line ConditionalExpression,StringLiteral,CallExpression: unreachable from validated input; the NOT NULL constraint on match_team_members still rejects it
      if (matchTeamId == null) throw new Error("Failed to create match teams.");
      return roundIds.map((roundId) => ({ matchTeamId, roundId }));
    }),
  );
}
