import { cache } from "react";
import { and, asc, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import { matches, pairingMembers, players, rounds } from "@/db/schema";
import { hasPlatformAdminRole } from "@/modules/players/server";
import { EVENT_KINDS, type EventKind } from "./events";

const accessedRoundColumns = {
  id: rounds.id,
  playerId: rounds.playerId,
  courseId: rounds.courseId,
  tournamentId: rounds.tournamentId,
  matchId: rounds.matchId,
};

export type AccessedRound = {
  id: number;
  playerId: string;
  courseId: number;
  tournamentId: number | null;
  matchId: number | null;
};

type Viewer = { id: string; platformAdmin: boolean };

export type RoundManageFailure =
  | { ok: false; reason: "not_found"; error: string }
  | { ok: false; reason: "cannot_manage"; error: string };

export const ROUND_NOT_FOUND = {
  ok: false,
  reason: "not_found",
  error: "Round not found.",
} as const;
export const CANNOT_MANAGE_ROUND = {
  ok: false,
  reason: "cannot_manage",
  error: "You can't change this Round's settings.",
} as const;

export type RoundAccess = {
  round: AccessedRound;
  canScore: boolean;
  canManage: boolean;
  otherScorableRoundIds: number[];
};

function decideAccess(
  viewer: Viewer,
  round: AccessedRound,
  sameGroup: { playerId: string }[],
  matchCreatorId: string | null,
) {
  const canManage = round.playerId === viewer.id || viewer.platformAdmin;
  const canScore =
    canManage ||
    matchCreatorId === viewer.id ||
    sameGroup.some((other) => other.playerId === viewer.id);
  return { canScore, canManage };
}

export async function readRoundAccess(
  viewerPlayerId: string,
  roundId: number,
): Promise<RoundAccess | null> {
  const [round] = await db
    .select(accessedRoundColumns)
    .from(rounds)
    .where(eq(rounds.id, roundId))
    .limit(1);
  if (!round) return null;

  const [viewer, sameGroup, matchCreatorId] = await Promise.all([
    readViewer(viewerPlayerId),
    readPairingOrMatchRounds(round),
    readMatchCreatorId(round.matchId),
  ]);
  const { canScore, canManage } = decideAccess(
    viewer,
    round,
    sameGroup,
    matchCreatorId,
  );

  return {
    round,
    canScore,
    canManage,
    otherScorableRoundIds: canScore
      ? sameGroup.map((other) => other.roundId)
      : [],
  };
}

export const getRoundAccess = cache(readRoundAccess);

export type EventRoundAccess = {
  scorableRoundIds: number[];
  manageableRoundIds: number[];
  canImportScorecard: boolean;
};

export const getEventRoundAccess = cache(
  async (
    viewerPlayerId: string,
    eventKind: EventKind,
    eventId: number,
  ): Promise<EventRoundAccess> => {
    const [eventRounds, viewer, { groupOf, matchCreatorId }] =
      await Promise.all([
        db
          .select(accessedRoundColumns)
          .from(rounds)
          .where(EVENT_KINDS[eventKind].roundsOf(eventId)),
        readViewer(viewerPlayerId),
        readEventScoringGroups[eventKind](eventId),
      ]);

    const scorableRoundIds: number[] = [];
    const manageableRoundIds: number[] = [];
    for (const round of eventRounds) {
      const group = groupOf(round.id);
      const sameGroup =
        group == null
          ? []
          : eventRounds.filter(
              (other) => other.id !== round.id && groupOf(other.id) === group,
            );
      const { canScore, canManage } = decideAccess(
        viewer,
        round,
        sameGroup,
        matchCreatorId,
      );
      if (canScore) scorableRoundIds.push(round.id);
      if (canManage) manageableRoundIds.push(round.id);
    }

    const ownRoundId = eventRounds.find(
      (round) => round.playerId === viewerPlayerId,
    )?.id;
    return {
      scorableRoundIds,
      manageableRoundIds,
      canImportScorecard: scorableRoundIds.some((id) => id !== ownRoundId),
    };
  },
);

async function readViewer(playerId: string): Promise<Viewer> {
  return { id: playerId, platformAdmin: await hasPlatformAdminRole(playerId) };
}

type EventScoringGroups = {
  groupOf: (roundId: number) => number | undefined;
  matchCreatorId: string | null;
};

const readEventScoringGroups: Record<
  EventKind,
  (eventId: number) => Promise<EventScoringGroups>
> = {
  tournament: async (tournamentId) => {
    const members = await db
      .select({
        roundId: pairingMembers.roundId,
        pairingId: pairingMembers.pairingId,
      })
      .from(pairingMembers)
      .where(eq(pairingMembers.tournamentId, tournamentId));
    const pairingIdByRound = new Map(
      members.map((member) => [member.roundId, member.pairingId]),
    );
    return {
      groupOf: (roundId) => pairingIdByRound.get(roundId),
      matchCreatorId: null,
    };
  },
  match: async (matchId) => ({
    groupOf: () => matchId,
    matchCreatorId: await readMatchCreatorId(matchId),
  }),
};

async function readPairingOrMatchRounds(
  round: AccessedRound,
): Promise<{ roundId: number; playerId: string }[]> {
  const nameOrder = [
    asc(players.lastName),
    asc(players.firstName),
    asc(players.username),
    asc(rounds.id),
  ];

  if (round.matchId != null) {
    return db
      .select({ roundId: rounds.id, playerId: rounds.playerId })
      .from(rounds)
      .innerJoin(players, eq(players.id, rounds.playerId))
      .where(and(eq(rounds.matchId, round.matchId), ne(rounds.id, round.id)))
      .orderBy(...nameOrder);
  }

  if (round.tournamentId == null) return [];

  const [membership] = await db
    .select({ pairingId: pairingMembers.pairingId })
    .from(pairingMembers)
    .where(eq(pairingMembers.roundId, round.id))
    .limit(1);
  if (!membership) return [];

  return db
    .select({ roundId: rounds.id, playerId: rounds.playerId })
    .from(pairingMembers)
    .innerJoin(rounds, eq(rounds.id, pairingMembers.roundId))
    .innerJoin(players, eq(players.id, rounds.playerId))
    .where(
      and(
        eq(pairingMembers.pairingId, membership.pairingId),
        ne(pairingMembers.roundId, round.id),
      ),
    )
    .orderBy(...nameOrder);
}

async function readMatchCreatorId(matchId: number | null) {
  if (matchId == null) return null;
  const [match] = await db
    .select({ createdByPlayerId: matches.createdByPlayerId })
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1);
  return match?.createdByPlayerId ?? null;
}
