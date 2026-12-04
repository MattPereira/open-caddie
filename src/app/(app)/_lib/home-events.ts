import { toIsoDate } from "@/lib/dates";
import { getAllMatches } from "@/modules/matches/server";
import { getAllTournaments } from "@/modules/tournaments/server";

export async function getHomeEvents() {
  const [tournaments, matches] = await Promise.all([
    getAllTournaments(),
    getAllMatches(),
  ]);

  return {
    tournaments: tournaments.map((tournament) => ({
      id: tournament.id,
      date: toIsoDate(tournament.date),
      clubName: tournament.clubName,
      courseName: tournament.courseName,
      courseImgUrl: tournament.courseImgUrl,
      playerCount: tournament.playerCount,
    })),
    matches: matches.map((match) => ({
      id: match.id,
      date: toIsoDate(match.date),
      format: match.format,
      courseName: match.courseName,
      courseImgUrl: match.courseImgUrl,
      playerCount: match.playerCount,
    })),
  };
}
