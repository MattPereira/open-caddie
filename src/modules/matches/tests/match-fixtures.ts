// Stryker disable all: test helpers moved out of *.test.ts files, which are never mutated
import { required } from "@/lib/required";
import * as matches from "@/modules/matches/server";
import { getMatchRounds } from "@/modules/rounds/server";
import type { Fixtures } from "@/test/fixtures";

type MatchFormat = matches.MatchCreateInput["format"];
type Course = Awaited<ReturnType<Fixtures["course"]>>;

/** The shared fixtures plus ones only Match tests use. */
export function withMatchFixtures(fixtures: Fixtures) {
  async function players(count: number) {
    const list = [];
    for (let i = 0; i < count; i += 1) list.push(await fixtures.player());
    return list;
  }

  async function create(
    creatorId: string,
    c: Course,
    format: MatchFormat,
    playerIds: string[],
    teams: [string[], string[]] = [[], []],
  ) {
    return matches.createMatch(creatorId, {
      date: "2026-01-01",
      courseHandle: c.course.handle,
      format,
      teeId: c.tee.id,
      playerIds,
      teamOnePlayerIds: teams[0],
      teamTwoPlayerIds: teams[1],
    });
  }

  async function matchRounds(matchId: number) {
    const { rounds } = await getMatchRounds(matchId);
    return rounds.toSorted((a, b) => a.id - b.id);
  }

  async function matchRow(matchId: number) {
    return (await matches.getMatchById(matchId)) ?? null;
  }

  /** Team name → sorted Player ids. */
  async function teams(matchId: number) {
    const match = required(await matches.getMatchById(matchId), "match");
    return Object.fromEntries(
      match.teams.map((team) => [
        team.name,
        team.rounds.map((round) => round.playerId).sort(),
      ]),
    );
  }

  return { ...fixtures, players, create, matchRounds, matchRow, teams };
}
