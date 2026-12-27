import { displayName, getInitials } from "@/modules/players";
import { getClubSeasons, getSeasonStandings } from "@/modules/seasons/server";
import { topRowsAndViewer } from "./top-rows-and-viewer";

export type HomeStandings = NonNullable<
  Awaited<ReturnType<typeof getHomeStandings>>
>;

export async function getHomeStandings(
  club: { id: number; handle: string; name: string; logo: string | null },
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
    season: latest.season,
    clubName: club.name,
    clubLogo: club.logo,
    href: `/clubs/${club.handle}`,
    rows: topRowsAndViewer(
      standings.players.map((standing) => ({
        playerId: standing.playerId,
        name: displayName(standing),
        initials: getInitials(standing),
        image: standing.image,
        position: standing.position,
        tied: standing.tied,
        points: standing.points.total,
        isViewer: standing.playerId === playerId,
      })),
    ),
  };
}
