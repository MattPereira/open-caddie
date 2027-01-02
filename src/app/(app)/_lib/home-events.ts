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
import { eventStatus, type EventStatus } from "./event-status";
import { selectHeadline, type EventRef } from "./home-selection";
import { topRowsAndViewer } from "./top-rows-and-viewer";
import { summarizeMatch } from "./match-summary";

type HomePlayer = {
  playerId: string;
  name: string;
  initials: string;
  image: string | null;
  isViewer: boolean;
};

export type HomeLeader = HomePlayer & {
  position: number;
  tied: boolean;
  progress: string | null;
  netToPar: number;
};

export type HomeEvent = {
  kind: EventRef["kind"];
  href: string;
  date: string;
  status: EventStatus;
  title: string;
  clubLogo: string | null;
  courseName: string;
  detail: string;
  viewerStrokes: number | null;
  joinableTournamentId: number | null;
  players: HomePlayer[];
  leaders: HomeLeader[];
};

type Viewer = { playerId: string; today: string; isPlaying: boolean };

export async function getHomeHeadline({
  playerId,
  today,
  clubIds,
  activeEvent,
}: {
  playerId: string;
  today: string;
  clubIds: number[];
  activeEvent: EventRef | null;
}) {
  const [tournaments, matches, played] = await Promise.all([
    getAllTournaments(),
    getAllMatches(),
    getPlayedEventsForPlayer(playerId),
  ]);
  const selected = selectHeadline({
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
    today,
  });

  const ref = activeEvent ?? selected;
  return {
    event: ref
      ? await readEvent(ref, {
          playerId,
          today,
          isPlaying: activeEvent !== null,
        })
      : null,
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
  const isOver = shared.status === "completed";
  const canJoin = await isTournamentJoinable(
    viewer.playerId,
    id,
    parseDateOnly(viewer.today),
  );
  const isInPlay =
    !isOver && tournament.rounds.some((round) => !round.isComplete);
  const leaderboard = tournamentLeaderboard(
    tournament.rounds.filter((round) => !isOver || round.isComplete),
  ).map(({ round, thru, netToPar, position, tied }) => ({
    ...homePlayer(round, viewer),
    position,
    tied,
    progress: roundProgress({ round, thru, isInPlay, viewer }),
    netToPar,
  }));
  return {
    ...shared,
    kind: "tournament",
    href: `/tournaments/${id}`,
    title: tournament.clubName,
    clubLogo: tournament.clubLogo,
    joinableTournamentId: canJoin ? id : null,
    leaders: topRowsAndViewer(leaderboard),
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
    kind: "match",
    href: `/matches/${id}`,
    title,
    clubLogo: null,
    joinableTournamentId: null,
    leaders: [],
    detail: outcome,
  };
}

function sharedFields(
  event: {
    date: Date;
    courseName: string;
    rounds: (Parameters<typeof homePlayer>[0] & {
      isComplete: boolean;
      recordedStrokesCount: number;
      totalStrokes: number;
    })[];
  },
  viewer: Viewer,
) {
  const viewerRound = event.rounds.find(
    (round) => round.playerId === viewer.playerId,
  );
  const date = toIsoDate(event.date);
  return {
    date,
    status: eventStatus({
      date,
      today: viewer.today,
      isViewerPlaying: viewer.isPlaying,
      rounds: event.rounds,
    }),
    courseName: event.courseName,
    players: event.rounds.map((round) => homePlayer(round, viewer)),
    viewerStrokes: viewerRound?.isComplete ? viewerRound.totalStrokes : null,
  };
}

function roundProgress({
  round,
  thru,
  isInPlay,
  viewer,
}: {
  round: { playerId: string; isComplete: boolean; totalStrokes: number };
  thru: number;
  isInPlay: boolean;
  viewer: Viewer;
}) {
  if (isInPlay) return round.isComplete ? "final" : `thru ${thru}`;
  return round.playerId === viewer.playerId
    ? `shot ${round.totalStrokes}`
    : null;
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
