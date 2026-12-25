import { displayName, getInitials } from "@/modules/players";
import { formatStandingPosition } from "@/modules/seasons";
import { getClubSeasons, getSeasonStandings } from "@/modules/seasons/server";

export type HomeStandings = NonNullable<
  Awaited<ReturnType<typeof getHomeStandings>>
>;

export async function getHomeStandings(
  club: { id: number; handle: string; name: string },
  playerId: string,
) {
  const [latest] = await getClubSeasons(club.id);
  if (!latest) return null;
  const standings = await getSeasonStandings({
    clubId: club.id,
    season: latest.season,
  });
  if (!standings || standings.players.length === 0) return null;

  return {
    clubName: club.name,
    href: `/clubs/${club.handle}`,
    rows: standings.players.map((standing) => ({
      playerId: standing.playerId,
      name: displayName(standing),
      initials: getInitials(standing),
      image: standing.image,
      position: standing.position,
      positionLabel: formatStandingPosition(standing),
      tied: standing.tied,
      points: standing.points.total,
      isViewer: standing.playerId === playerId,
    })),
  };
}
