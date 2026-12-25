import { parseDateOnly, toIsoDate } from "@/lib/dates";
import { getAllMatches, getMatchById } from "@/modules/matches/server";
import { displayName, getInitials } from "@/modules/players";
import {
  isTournamentJoinable,
  getPlayedEventsForPlayer,
} from "@/modules/rounds/server";
import {
  tournamentLeaderboard,
  tournamentRankingByStrokes,
} from "@/modules/tournaments";
import {
  getAllTournaments,
  getTournamentById,
} from "@/modules/tournaments/server";
import { selectHomeEvents, type EventRef } from "./home-selection";
import { summarizeMatch } from "./match-summary";

const LEADER_LIMIT = 3;

type HomePlayer = {
  playerId: string;
  name: string;
  initials: string;
  image: string | null;
  isViewer: boolean;
};

export type HomeLeader = HomePlayer & {
  thru: number;
  isComplete: boolean;
  netToPar: number;
};

export type HomeEvent = {
  key: string;
  kind: EventRef["kind"];
  href: string;
  date: string;
  title: string;
  courseName: string;
  courseImgUrl: string | null;
  isLive: boolean;
  isPlaying: boolean;
  thru: number;
  detail: string;
  viewerStrokes: number | null;
  joinableTournamentId: number | null;
  players: HomePlayer[];
  leaders: HomeLeader[];
};

type Viewer = { playerId: string; today: string };

export async function getHomeEvents({
  playerId,
  today,
  clubIds,
  activeEvent,
}: Viewer & { clubIds: number[]; activeEvent: EventRef | null }) {
  const [tournaments, matches, played] = await Promise.all([
    getAllTournaments(),
    getAllMatches(),
    getPlayedEventsForPlayer(playerId),
  ]);
  const selected = selectHomeEvents({
    tournaments: tournaments.map((tournament) => ({
      ...tournament,
      date: toIsoDate(tournament.date),
    })),
    matches: matches.map((match) => ({
      ...match,
      date: toIsoDate(match.date),
    })),
    played,
    clubIds,
    playerId,
    today,
    activeEvent,
  });

  const viewer = { playerId, today };
  const readAll = async (refs: EventRef[]) =>
    (await Promise.all(refs.map((ref) => readEvent(ref, viewer)))).filter(
      (event) => event !== null,
    );
  const headlineRef = activeEvent ?? selected.headline;
  const [headline, recentTournaments, recentMatches] = await Promise.all([
    headlineRef ? readEvent(headlineRef, viewer) : null,
    readAll(selected.tournaments),
    readAll(selected.matches),
  ]);

  return {
    headline,
    tournaments: recentTournaments,
    matches: recentMatches,
    hasPlayed: played.length > 0,
  };
}

function readEvent({ kind, id }: EventRef, viewer: Viewer) {
  return kind === "tournament"
    ? readTournament(id, viewer)
    : readMatch(id, viewer);
}

async function readTournament(
  id: number,
  viewer: Viewer,
): Promise<HomeEvent | null> {
  const tournament = await getTournamentById(id);
  if (!tournament) return null;
  const shared = sharedFields(tournament, viewer);
  const [winner] = tournamentRankingByStrokes(tournament.rounds);
  const isOver = shared.date < viewer.today;
  const canJoin =
    !shared.isPlaying &&
    !isOver &&
    (await isTournamentJoinable(
      viewer.playerId,
      id,
      parseDateOnly(viewer.today),
    ));
  return {
    ...shared,
    key: `tournament-${id}`,
    kind: "tournament",
    href: `/tournaments/${id}`,
    title: tournament.clubName,
    joinableTournamentId: canJoin ? id : null,
    leaders: tournamentLeaderboard(
      tournament.rounds.filter((round) => !isOver || round.isComplete),
    )
      .slice(0, LEADER_LIMIT)
      .map(({ round, thru, netToPar }) => ({
        ...homePlayer(round, viewer),
        thru,
        isComplete: round.isComplete,
        netToPar,
      })),
    detail:
      isOver && winner?.netStrokes != null
        ? `${displayName(winner)} won, net ${winner.netStrokes.toFixed(1)}`
        : playerCount(tournament.rounds.length),
  };
}

async function readMatch(
  id: number,
  viewer: Viewer,
): Promise<HomeEvent | null> {
  const match = await getMatchById(id);
  if (!match) return null;
  const { title, outcome } = summarizeMatch({
    format: match.format,
    rounds: match.rounds.map((round) => ({
      ...round,
      name: round.lastName || displayName(round),
    })),
    teams: match.teams,
    holes: match.course.holes,
  });
  return {
    ...sharedFields(match, viewer),
    key: `match-${id}`,
    kind: "match",
    href: `/matches/${id}`,
    title,
    joinableTournamentId: null,
    leaders: [],
    detail: outcome,
  };
}

function sharedFields(
  event: {
    date: Date;
    courseName: string;
    courseImgUrl: string | null;
    rounds: (Parameters<typeof homePlayer>[0] & {
      isComplete: boolean;
      recordedStrokesCount: number;
      totalStrokes: number;
    })[];
  },
  viewer: Viewer,
) {
  const { playerId, today } = viewer;
  const date = toIsoDate(event.date);
  const viewerRound = event.rounds.find((round) => round.playerId === playerId);
  const thru = Math.max(
    0,
    ...event.rounds.map((round) => round.recordedStrokesCount),
  );
  return {
    date,
    courseName: event.courseName,
    courseImgUrl: event.courseImgUrl,
    isLive:
      date === today &&
      thru > 0 &&
      event.rounds.some((round) => !round.isComplete),
    players: event.rounds.map((round) => homePlayer(round, viewer)),
    isPlaying: viewerRound !== undefined,
    thru,
    viewerStrokes: viewerRound?.isComplete ? viewerRound.totalStrokes : null,
  };
}

function homePlayer(
  round: {
    playerId: string;
    firstName: string | null;
    lastName: string | null;
    username: string | null;
    image: string | null;
  },
  viewer: Viewer,
): HomePlayer {
  return {
    playerId: round.playerId,
    name: displayName(round),
    initials: getInitials(round),
    image: round.image,
    isViewer: round.playerId === viewer.playerId,
  };
}

function playerCount(count: number) {
  return count === 1 ? "1 Player" : `${count} Players`;
}
