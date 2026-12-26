import { beforeEach } from "vitest";

import { required } from "@/lib/required";
import {
  addClubMember,
  createClub,
  type ClubWriteInput,
} from "@/modules/clubs/server";
import { HOLE_COUNT } from "@/modules/courses";
import {
  createCourse,
  getCourseForEdit,
  updateCourse,
  type CourseCreateInput,
  type CourseUpdateInput,
} from "@/modules/courses/server";
import { matchFormatPolicy } from "@/modules/matches";
import { createMatch, type MatchCreateInput } from "@/modules/matches/server";
import {
  createFirstPlatformAdmin,
  createPlayer,
} from "@/modules/players/server";
import {
  deleteRound,
  getMatchRounds,
  getTournamentRounds,
  recordScorecardChanges,
} from "@/modules/rounds/server";
import {
  addPlayersToTournament,
  assignRoundToPairing,
  createPairing,
  createTournament,
  getTournamentById,
} from "@/modules/tournaments/server";

export const PAR_THREE_HOLES = [3, 7, 12, 16];

const EVENT_DATE = "2026-01-01";

type ScorecardChanges = Parameters<typeof recordScorecardChanges>[1];
type HoleScoreChange = NonNullable<ScorecardChanges["scores"]>[number];
type GreenieChange = NonNullable<ScorecardChanges["greenies"]>[number];

const ZERO_POINT_RULES = {
  participation: 0,
  pars: 0,
  birdies: 0,
  eagles: 0,
  aces: 0,
  strokes: { positions: [0] },
  putts: { positions: [0] },
  greenies: { tiers: [{ maxFt: null, pts: 0 }] },
};

export type FixtureCourse = {
  id: number;
  handle: string;
  name: string;
  imgUrl: string | null;
};
export type FixtureTee = {
  id: number;
  courseId: number;
  name: string;
  color: string | null;
  rating: string;
  slope: number;
};
export type FixturePlayer = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  platformAdmin: boolean;
};
type FixtureRound = {
  id: number;
  playerId: string;
  courseId: number;
  teeId: number;
  date: Date;
  tournamentId: number | null;
  matchId: number | null;
};

const DEFAULT_FOUR_BALL_TEAMS: [number[], number[]] = [
  [0, 1],
  [2, 3],
];

function smallestFormatFor(playerCount: number): MatchCreateInput["format"] {
  if (playerCount <= 2) return "singles_match_play";
  return playerCount === 3 ? "three_ball_match_play" : "four_ball_match_play";
}

function ok<T extends { ok: boolean }>(
  result: T,
  what: string,
): Extract<T, { ok: true }> {
  if (!result.ok) {
    throw new Error(`${what} failed: ${JSON.stringify(result)}`);
  }
  return result as Extract<T, { ok: true }>;
}

export function fixturePar(hole: number) {
  return PAR_THREE_HOLES.includes(hole) ? 3 : 4;
}

function standardHoles() {
  return Array.from({ length: HOLE_COUNT }, (_, index) => ({
    hole: index + 1,
    par: fixturePar(index + 1),
    handicap: index + 1,
  }));
}

function blankYardages() {
  return Array.from({ length: HOLE_COUNT }, () => "" as const);
}

export function createFixtures() {
  let seeded: Promise<{ id: string }> | undefined;
  beforeEach(() => {
    seeded = undefined;
  });

  async function admin() {
    seeded ??= createFirstPlatformAdmin({
      email: "admin@example.com",
      firstName: "Admin",
      lastName: "Fixture",
    }).then((result) => ok(result, "admin"));
    return (await seeded).id;
  }

  async function player({
    platformAdmin = false,
    firstName = "Player",
    lastName = crypto.randomUUID(),
    username = "",
  } = {}): Promise<FixturePlayer> {
    const values = {
      email: `player-${crypto.randomUUID()}@example.com`,
      firstName,
      lastName,
      username,
      image: "",
      platformAdmin,
    };
    const created = ok(await createPlayer(await admin(), values), "player");
    return {
      id: created.id,
      email: created.email,
      firstName: values.firstName,
      lastName: values.lastName,
      platformAdmin,
    };
  }

  async function course(
    overrides: Partial<CourseCreateInput> = {},
  ): Promise<{ course: FixtureCourse; tee: FixtureTee }> {
    const suffix = crypto.randomUUID();
    const values: CourseCreateInput = {
      handle: `course-${suffix}`,
      name: `Course ${suffix}`,
      imgUrl: "",
      tees: [
        {
          name: "Blue",
          color: "",
          rating: "72",
          slope: 120,
          yardages: blankYardages(),
          sortOrder: 0,
        },
      ],
      holes: standardHoles(),
      ...overrides,
    };
    const created = ok(await createCourse(await admin(), values), "course");
    const stored = required(
      await getCourseForEdit(created.handle),
      "created course",
    );
    const [firstTee] = stored.tees;
    return {
      course: {
        id: stored.id,
        handle: stored.handle,
        name: stored.name,
        imgUrl: stored.imgUrl,
      },
      tee: {
        id: firstTee.id,
        courseId: stored.id,
        name: firstTee.name,
        color: firstTee.color,
        rating: firstTee.rating,
        slope: firstTee.slope,
      },
    };
  }

  async function editTees(
    courseHandle: string,
    edit: (tees: CourseUpdateInput["tees"]) => CourseUpdateInput["tees"],
  ) {
    const current = required(
      await getCourseForEdit(courseHandle),
      "course to edit",
    );
    const tees: CourseUpdateInput["tees"] = current.tees.map((existing) => ({
      id: existing.id,
      name: existing.name,
      color: existing.color ?? "",
      rating: existing.rating,
      slope: existing.slope,
      yardages: existing.yardages.map((yards) => yards ?? ("" as const)),
      sortOrder: existing.sortOrder,
    }));
    ok(
      await updateCourse(await admin(), {
        id: current.id,
        handle: current.handle,
        name: current.name,
        imgUrl: current.imgUrl ?? "",
        tees: edit(tees),
        holes: current.holes,
      }),
      "editTees",
    );
    return current.id;
  }

  async function tee(
    courseHandle: string,
    name = "White",
  ): Promise<FixtureTee> {
    const courseId = await editTees(courseHandle, (tees) => [
      ...tees,
      {
        name,
        color: "",
        rating: "70",
        slope: 115,
        yardages: blankYardages(),
        sortOrder: tees.length,
      },
    ]);
    const added = required(
      (await getCourseForEdit(courseHandle))?.tees.find(
        (stored) => stored.name === name,
      ),
      "added tee",
    );
    return {
      id: added.id,
      courseId,
      name,
      color: added.color,
      rating: added.rating,
      slope: added.slope,
    };
  }

  async function club({
    pointRules = ZERO_POINT_RULES,
    countedRoundLimit,
  }: Partial<Pick<ClubWriteInput, "pointRules" | "countedRoundLimit">> = {}) {
    const suffix = crypto.randomUUID();
    const handle = `club-${suffix}`;
    const name = `Club ${suffix}`;
    const created = ok(
      await createClub(await admin(), {
        handle,
        name,
        logo: "",
        pointRules,
        countedRoundLimit,
      }),
      "club",
    );
    return { id: created.id, handle, name };
  }

  async function clubMember(clubId: number, playerId: string) {
    ok(await addClubMember(await admin(), { clubId, playerId }), "clubMember");
  }

  async function tournament({
    date = EVENT_DATE,
    club: owner,
    seasonId = null,
    startNextSeason = false,
    on,
  }: {
    date?: string;
    club?: { id: number; handle: string };
    on?: { course: FixtureCourse; tee: FixtureTee };
    seasonId?: number | null;
    startNextSeason?: boolean;
  } = {}) {
    const { course: tournamentCourse, tee: tournamentTee } =
      on ?? (await course());
    const tournamentClub = owner ?? (await club());
    const created = ok(
      await createTournament(await admin(), {
        clubHandle: tournamentClub.handle,
        date,
        courseHandle: tournamentCourse.handle,
        teeId: tournamentTee.id,
        seasonId,
        startNextSeason,
      }),
      "tournament",
    );
    const stored = required(
      await getTournamentById(required(created.id, "tournament id")),
      "created tournament",
    );
    return {
      tournament: {
        id: stored.id,
        seasonId: stored.seasonId,
        date: stored.date,
        courseId: stored.courseId,
        teeId: stored.teeId,
      },
      club: tournamentClub,
      course: tournamentCourse,
      tee: tournamentTee,
    };
  }

  type Tournament = Awaited<ReturnType<typeof tournament>>;

  async function tournamentPlayer(t: Tournament, entrant?: FixturePlayer) {
    const tournamentEntrant = entrant ?? (await player());
    ok(
      await addPlayersToTournament(await admin(), {
        tournamentId: t.tournament.id,
        playerIds: [tournamentEntrant.id],
      }),
      "tournamentPlayer",
    );
    const { rounds } = await getTournamentRounds(t.tournament.id);
    const stored = required(
      rounds.find((r) => r.playerId === tournamentEntrant.id),
      "tournament round",
    );
    const round: FixtureRound = {
      id: stored.id,
      playerId: tournamentEntrant.id,
      courseId: t.tournament.courseId,
      teeId: t.tournament.teeId,
      date: t.tournament.date,
      tournamentId: t.tournament.id,
      matchId: null,
    };
    return { player: tournamentEntrant, round };
  }

  async function matchRound({
    playerId,
    date = EVENT_DATE,
    ...where
  }: {
    playerId?: string;
    date?: string;
  } & (
    | { courseHandle: string; teeId: number }
    | { courseHandle?: undefined; teeId?: undefined }
  ) = {}) {
    const roundPlayerId = playerId ?? (await player()).id;
    const { courseHandle, teeId } =
      where.courseHandle === undefined
        ? await course().then((c) => ({
            courseHandle: c.course.handle,
            teeId: c.tee.id,
          }))
        : where;
    const opponent = await player();
    const created = ok(
      await createMatch(roundPlayerId, {
        date,
        courseHandle,
        format: "singles_match_play",
        teeId,
        playerIds: [roundPlayerId, opponent.id],
        teamOnePlayerIds: [],
        teamTwoPlayerIds: [],
      }),
      "matchRound",
    );
    const matchId = required(created.id, "match id");
    const { rounds } = await getMatchRounds(matchId);
    const roundOf = (id: string) =>
      required(
        rounds.find((r) => r.playerId === id),
        "match round",
      );
    ok(
      await deleteRound(opponent.id, roundOf(opponent.id).id),
      "opponent round delete",
    );
    return { id: roundOf(roundPlayerId).id, playerId: roundPlayerId, matchId };
  }

  async function pairing(tournamentId: number, roundIds: number[]) {
    const actor = await admin();
    const created = ok(await createPairing(actor, { tournamentId }), "pairing");
    const pairingId = required(created.id, "pairing id");
    for (const roundId of roundIds) {
      ok(
        await assignRoundToPairing(actor, { pairingId, roundId }),
        "pairing member",
      );
    }
    return pairingId;
  }

  async function match(
    playerCount: number,
    {
      creatorPlays = true,
      format = smallestFormatFor(playerCount),
      teams = [[], []],
    }: {
      creatorPlays?: boolean;
      format?: MatchCreateInput["format"];
      teams?: [number[], number[]];
    } = {},
  ) {
    const { course: matchCourse, tee: matchTee } = await course();
    const creator = await player();
    const matchPlayers: FixturePlayer[] = [];
    for (let i = 0; i < playerCount; i += 1) {
      matchPlayers.push(i === 0 && creatorPlays ? creator : await player());
    }
    const rosterSize = matchFormatPolicy(format).playerCount;
    if (playerCount > rosterSize) {
      throw new Error(`A ${format} Match holds at most ${rosterSize} players.`);
    }
    const fillers: FixturePlayer[] = [];
    while (matchPlayers.length + fillers.length < rosterSize) {
      fillers.push(await player());
    }
    const roster = [...matchPlayers, ...fillers];
    const [teamOne, teamTwo] =
      format === "four_ball_match_play" && teams.every((t) => t.length === 0)
        ? DEFAULT_FOUR_BALL_TEAMS
        : teams;
    const created = ok(
      await createMatch(creator.id, {
        date: EVENT_DATE,
        courseHandle: matchCourse.handle,
        format,
        teeId: matchTee.id,
        playerIds: roster.map((p) => p.id),
        teamOnePlayerIds: teamOne.map((i) => roster[i].id),
        teamTwoPlayerIds: teamTwo.map((i) => roster[i].id),
      }),
      "match",
    );
    const matchId = required(created.id, "match id");
    const fillerIds = new Set(fillers.map((f) => f.id));
    for (const r of (await getMatchRounds(matchId)).rounds) {
      if (fillerIds.has(r.playerId)) {
        ok(await deleteRound(r.playerId, r.id), "filler round delete");
      }
    }
    const { rounds } = await getMatchRounds(matchId);
    const date = new Date(`${EVENT_DATE}T00:00:00.000Z`);
    const players = matchPlayers.map((matchPlayer) => {
      const stored = required(
        rounds.find((r) => r.playerId === matchPlayer.id),
        "match round",
      );
      const round: FixtureRound = {
        id: stored.id,
        playerId: matchPlayer.id,
        courseId: matchCourse.id,
        teeId: matchTee.id,
        date,
        tournamentId: null,
        matchId,
      };
      return { player: matchPlayer, round };
    });
    return {
      match: {
        id: matchId,
        courseId: matchCourse.id,
        courseHandle: matchCourse.handle,
        format,
        createdByPlayerId: creator.id,
        date,
      },
      course: matchCourse,
      tee: matchTee,
      creator,
      players,
    };
  }

  async function scores(
    roundId: number,
    holes: { hole: number; strokes: number | null; putts?: number | null }[],
  ) {
    const changes: HoleScoreChange[] = holes.map((hole) => ({
      roundId,
      ...hole,
    }));
    ok(
      await recordScorecardChanges(await admin(), { scores: changes }),
      "scores",
    );
  }

  async function greenie(
    roundId: number,
    hole: number,
    distance: GreenieChange["distance"],
  ) {
    ok(
      await recordScorecardChanges(await admin(), {
        greenies: [{ roundId, hole, distance }],
      }),
      "greenie",
    );
  }

  return {
    admin,
    player,
    course,
    editTees,
    tee,
    club,
    clubMember,
    tournament,
    tournamentPlayer,
    matchRound,
    pairing,
    match,
    scores,
    greenie,
  };
}

export type Fixtures = ReturnType<typeof createFixtures>;
