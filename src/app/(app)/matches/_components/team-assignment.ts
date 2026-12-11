import { matchFormatPolicy } from "@/modules/matches";

const TEAM_SIZE = matchFormatPolicy("four_ball_match_play").teamSize;

export type Teams<T> = { one: T[]; two: T[] };

export function assignToTeam<T>(
  teams: Teams<T>,
  id: T,
  team: 1 | 2,
): Teams<T> | null {
  if ((team === 1 ? teams.one : teams.two).includes(id)) return null;

  const wasOnOtherTeam = (team === 1 ? teams.two : teams.one).includes(id);
  let target = (team === 1 ? teams.one : teams.two).filter((m) => m !== id);
  const other = (team === 1 ? teams.two : teams.one).filter((m) => m !== id);

  if (target.length >= TEAM_SIZE) {
    if (!wasOnOtherTeam) return null;
    const [displaced, ...remaining] = target;
    target = remaining;
    other.push(displaced);
  }
  target.push(id);

  return team === 1 ? { one: target, two: other } : { one: other, two: target };
}

export function addToOpenTeam<T>(teams: Teams<T>, id: T): Teams<T> {
  if (teams.one.length < TEAM_SIZE)
    return { ...teams, one: [...teams.one, id] };
  if (teams.two.length < TEAM_SIZE)
    return { ...teams, two: [...teams.two, id] };
  return teams;
}

export function removeFromTeams<T>(teams: Teams<T>, id: T): Teams<T> {
  return {
    one: teams.one.filter((member) => member !== id),
    two: teams.two.filter((member) => member !== id),
  };
}
