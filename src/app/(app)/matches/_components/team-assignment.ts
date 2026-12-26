import type { MatchFormat } from "@/app/(app)/matches/schema";
import { matchFormatPolicy } from "@/modules/matches";

const TEAM_SIZE = matchFormatPolicy("four_ball_match_play").teamSize;

export type Teams<T> = { one: T[]; two: T[] };

export type Roster = {
  playerIds: string[];
  teamOnePlayerIds: string[];
  teamTwoPlayerIds: string[];
};

export function assignToTeam<T>(
  teams: Teams<T>,
  id: T,
  team: 1 | 2,
): Teams<T> | null {
  const [chosen, opposite] =
    team === 1 ? [teams.one, teams.two] : [teams.two, teams.one];
  if (chosen.includes(id)) return null;

  const wasOnOtherTeam = opposite.includes(id);
  let target = [...chosen];
  const other = opposite.filter((member) => member !== id);

  if (target.length >= TEAM_SIZE) {
    if (!wasOnOtherTeam) return null;
    const [displaced, ...remaining] = target;
    target = remaining;
    other.push(displaced);
  }
  target.push(id);

  return team === 1 ? { one: target, two: other } : { one: other, two: target };
}

export function rosterFor(
  format: MatchFormat,
  playerIds: string[],
  teams: Teams<string> = { one: [], two: [] },
): Roster {
  const seated = playerIds.slice(0, matchFormatPolicy(format).playerCount);
  if (format !== "four_ball_match_play") return rosterFromSides([seated]);

  const one = [...teams.one];
  const two = [...teams.two];
  for (const id of seated) {
    if (one.includes(id) || two.includes(id)) continue;
    (one.length <= two.length ? one : two).push(id);
  }
  return rosterFromSides([one, two]);
}

export function rosterFromSides(sides: string[][]): Roster {
  if (sides.length === 1) {
    return { playerIds: sides[0], teamOnePlayerIds: [], teamTwoPlayerIds: [] };
  }
  const [one, two] = sides;
  return {
    playerIds: Array.from({ length: TEAM_SIZE }, (_, seat) => [
      ...one.slice(seat, seat + 1),
      ...two.slice(seat, seat + 1),
    ]).flat(),
    teamOnePlayerIds: one,
    teamTwoPlayerIds: two,
  };
}

export function seatPlayer(
  sides: string[][],
  side: number,
  seat: number,
  playerId: string,
): string[][] {
  const occupant: string | undefined = sides[side][seat];
  const next = sides.map((members) =>
    members.flatMap((member) => {
      if (member === occupant) return [playerId];
      if (member !== playerId) return [member];
      return occupant === undefined ? [] : [occupant];
    }),
  );
  if (occupant === undefined) next[side].push(playerId);
  return next;
}
