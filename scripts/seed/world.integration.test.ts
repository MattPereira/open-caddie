import { beforeAll, describe, expect, it } from "vitest";

import { startOfTodayIn } from "@/lib/dates";
import { required } from "@/lib/required";
import {
  getAvailabilityRequest,
  getCurrentAvailabilityRequestId,
  getPlayerAvailabilityRequests,
} from "@/modules/availability/server";
import {
  getAllClubsFull,
  getClubByHandle,
  getClubMembersByHandle,
} from "@/modules/clubs/server";
import {
  courseScorecardImporter,
  getAllCourses,
  getCourseEditAccess,
} from "@/modules/courses/server";
import { scoreMatchSkins } from "@/modules/matches";
import { getAllMatches } from "@/modules/matches/server";
import { getAllPlayers } from "@/modules/players/server";
import { getMatchRounds, getTournamentRounds } from "@/modules/rounds/server";
import { getClubSeasons, getSeasonStandings } from "@/modules/seasons/server";
import { tournamentSkinsTable } from "@/modules/tournaments";
import { getAllTournaments } from "@/modules/tournaments/server";
import { seedWorld } from "./world";
import { PLAYER_IMAGES } from "./world/image-data";
import { PLAYERS } from "./world/players";
import type { SeededRoute } from "./world/routes";

describe("seedWorld", { tags: ["keeps-rows"] }, () => {
  let routes: SeededRoute[];
  beforeAll(async () => {
    routes = await seedWorld();
  });

  async function matchRounds(format: string, courseHandle: string) {
    const match = required(
      (await getAllMatches()).find(
        (m) => m.format === format && m.courseHandle === courseHandle,
      ),
      `${format} at ${courseHandle}`,
    );
    return getMatchRounds(match.id);
  }

  async function player(name: string) {
    return required(
      (await getAllPlayers()).find(
        (p) => `${p.firstName} ${p.lastName}` === name,
      ),
      name,
    );
  }

  async function playerId(name: string) {
    return (await player(name)).id;
  }

  async function clubTournaments(clubHandle: string) {
    return (await getAllTournaments()).filter(
      (t) => t.clubHandle === clubHandle,
    );
  }

  async function standings(clubHandle: string, season: number) {
    const club = required(await getClubByHandle(clubHandle), clubHandle);
    return required(
      await getSeasonStandings({ clubId: club.id, season }),
      `${clubHandle} Season ${season}`,
    );
  }

  it("seeds 21 Players, seven Courses and two Clubs sharing Members", async () => {
    const players = await getAllPlayers();
    expect(players).toHaveLength(21);
    expect(players.map(({ image }) => image)).toContain(PLAYER_IMAGES.panther);
    const courses = await getAllCourses();
    expect(courses).toHaveLength(7);
    expect(await getAllClubsFull()).toHaveLength(2);

    const mafia = await getClubMembersByHandle("mulligan-mafia");
    const hustlers = await getClubMembersByHandle("handicap-hustlers");
    const mafiaIds = new Set(mafia.map((m) => m.id));
    expect(hustlers.filter((m) => mafiaIds.has(m.id)).length).toBeGreaterThan(
      1,
    );
  });

  it("gives two Players a Course they created, one locked by another Player's Round", async () => {
    expect(
      await getCourseEditAccess(
        await playerId("Panther Woods"),
        "lost-ball-links",
      ),
    ).toBe("allowed");
    expect(
      await getCourseEditAccess(
        await playerId("John Nightly"),
        "bethpage-black",
      ),
    ).toBe("locked");
  });

  it("gives Mulligan Mafia a Past Season and a Current Season with Standings", async () => {
    const club = required(await getClubByHandle("mulligan-mafia"), "club");
    expect(await getClubSeasons(club.id)).toEqual([
      { season: 2 },
      { season: 1 },
    ]);
    expect((await standings("mulligan-mafia", 1)).players).toHaveLength(12);
    expect((await standings("mulligan-mafia", 2)).players).toHaveLength(13);
  });

  it("puts two Players level on points in Handicap Hustlers' Standings", async () => {
    const { players } = await standings("handicap-hustlers", 1);
    const total = async (name: string) => {
      const id = await playerId(name);
      return required(
        players.find((p) => p.playerId === id),
        `${name}'s standing`,
      ).points.total;
    };
    expect(await total("Vijay Swing")).toBe(await total("Max Bogey"));
  });

  it("seeds a Tournament whose Skins have dead holes and one Player winning several", async () => {
    const tournament = required(
      (await clubTournaments("mulligan-mafia")).find(
        (t) => t.courseHandle === "bethpage-black",
      ),
      "Bethpage Tournament",
    );
    const { rounds } = await getTournamentRounds(tournament.id);
    const { rows } = tournamentSkinsTable(rounds);
    expect(rows.reduce((sum, row) => sum + row.skinsWon, 0)).toBe(12);
    const phil = await playerId("Phil Nickelson");
    expect(rows.find((row) => row.round.playerId === phil)?.skinsWon).toBe(4);
  });

  it("starts a Player with one prior Tournament Round off scratch", async () => {
    const tournament = required(
      (await clubTournaments("mulligan-mafia")).find(
        (t) => t.courseHandle === "tpc-sawgrass" && t.season === 2,
      ),
      "today's Sawgrass Tournament",
    );
    const { rounds } = await getTournamentRounds(tournament.id);
    const rickieId = await playerId("Rickie Fowleri");
    const rickie = required(
      rounds.find((r) => r.playerId === rickieId),
      "Rickie's round",
    );
    expect(rickie.playingHandicap).toBe(0);
  });

  it("seeds a Four-Ball whose Match Skins carry over", async () => {
    const { course, rounds } = await matchRounds(
      "four_ball_match_play",
      "tpc-sawgrass",
    );
    const skins = scoreMatchSkins(rounds, course.holes);
    if (skins.status !== "ready") throw new Error("skins unavailable");
    const rickieId = await playerId("Rickie Fowleri");
    const rickie = required(
      rounds.find((r) => r.playerId === rickieId),
      "Rickie's round",
    );
    const sixth = required(
      skins.holes.find((h) => h.hole === 6),
      "hole 6",
    );
    expect(sixth.skinsAwarded).toBe(4);
    expect(sixth.winningRoundId).toBe(rickie.id);
  });

  it("leaves one Three-Ball Round without a Player Index Override, on another tee", async () => {
    const { rounds } = await matchRounds("three_ball_match_play", "mauna-kea");
    const collin = await playerId("Collin Mulligan");
    const [without] = rounds.filter((r) => r.playerIndexOverride === null);
    expect(without.playerId).toBe(collin);
    expect(new Set(rounds.map((r) => r.teeId)).size).toBe(2);
  });

  it("leaves the e2e unattached Player in no Club and no Round", async () => {
    const { firstName, lastName } = PLAYERS.casey;
    const casey = await player(`${firstName} ${lastName}`);
    expect(casey.roundsCount).toBe(0);
    for (const { handle } of await getAllClubsFull())
      expect(
        (await getClubMembersByHandle(handle)).map((m) => m.id),
      ).not.toContain(casey.id);
  });

  it("gives Mulligan Mafia a current Availability Request with some answers, one from a past Guest", async () => {
    const club = required(await getClubByHandle("mulligan-mafia"), "club");
    const today = startOfTodayIn("UTC", new Date());
    const requestId = required(
      await getCurrentAvailabilityRequestId(club.id, today),
      "current Availability Request",
    );
    const request = required(
      await getAvailabilityRequest(requestId, {
        clubId: club.id,
        viewerId: await playerId("Panther Woods"),
        today,
      }),
      "Availability Request",
    );

    expect(request).toMatchObject({ askedCount: 15, answeredCount: 9 });
    expect(request.viewer?.hasAnswered).toBe(false);
    expect(
      request.days.flatMap((day) => day.canPlay.map((p) => p.name)),
    ).toContain("Tyson DeShambles");
    expect(request.askedPlayers).toBeNull();
    expect(routes.map((route) => route.path)).toContain(
      `/clubs/mulligan-mafia/availability/${requestId}`,
    );
  });

  it("leaves Scottie with an unanswered Availability Request from each Club", async () => {
    const requests = await getPlayerAvailabilityRequests(
      await playerId("Scottie Shuffler"),
      startOfTodayIn("UTC", new Date()),
    );
    expect(
      requests.map(({ clubName, hasAnswered }) => ({ clubName, hasAnswered })),
    ).toEqual([
      { clubName: "Handicap Hustlers", hasAnswered: false },
      { clubName: "Mulligan Mafia", hasAnswered: false },
    ]);
  });

  it("gives a Platform Admin asked Players in every status, one opted out of emails", async () => {
    const club = required(await getClubByHandle("mulligan-mafia"), "club");
    const today = startOfTodayIn("UTC", new Date());
    const requestId = required(
      await getCurrentAvailabilityRequestId(club.id, today),
      "current Availability Request",
    );
    const request = await getAvailabilityRequest(requestId, {
      clubId: club.id,
      viewerId: await playerId("Pat Admin"),
      today,
    });
    const asked = required(request?.askedPlayers, "asked Players");
    const names = (players: typeof asked) => players.map((p) => p.name);

    expect(names(asked.filter((p) => !p.isEmailed))).toEqual([
      "Arnold Lemonade",
      "Collin Mulligan",
      "Scottie Shuffler",
    ]);
    expect(names(asked.filter((p) => p.hasOptedOut))).toEqual([
      "Scottie Shuffler",
    ]);
    expect(asked.filter((p) => !p.hasAnswered && p.isEmailed)).toHaveLength(3);
  });

  it("lists a route for every Tournament, Match and Course it seeds", async () => {
    const paths = routes.map((route) => route.path);

    const tournaments = [
      ...(await clubTournaments("mulligan-mafia")),
      ...(await clubTournaments("handicap-hustlers")),
    ];
    for (const { id } of tournaments)
      expect(paths).toContain(`/tournaments/${id}`);
    for (const { id } of await getAllMatches())
      expect(paths).toContain(`/matches/${id}`);
    for (const { handle } of await getAllCourses())
      expect(paths).toContain(`/courses/${handle}`);
    const pausedImports = await courseScorecardImporter.getPausedImports(
      await playerId("Panther Woods"),
    );
    expect(pausedImports).toHaveLength(1);
    expect(paths).toContain(`/courses/imports/${pausedImports[0].id}`);
    expect(paths).toContain(`/players/${await playerId("Adam Scotty")}`);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("refuses a database that already has Players", async () => {
    await expect(seedWorld()).rejects.toThrow("already has Players");
  });
});
