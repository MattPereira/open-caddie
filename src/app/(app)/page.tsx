import type { Metadata } from "next";

import { createPageMetadata } from "@/app/metadata";
import { InstallAppBanner } from "@/components/features/install-app/install-app-banner";
import { PasskeySetupOffer } from "@/components/features/passkey-prompt/passkey-setup-offer";
import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import {
  getAllClubsWithSeasons,
  getClubsForPlayer,
} from "@/modules/clubs/server";
import { getCoursesWithTees } from "@/modules/courses/server";
import { getAllPlayers, getCurrentPlayer } from "@/modules/players/server";
import { EventsSection } from "./_components/events-section";
import {
  ActiveRoundCard,
  EventHeadlineCard,
  StartRoundButton,
  StartRoundCard,
} from "./_components/headline-card";
import { StandingsSection } from "./_components/standings-section";
import { getHomeActiveRound } from "./_lib/active-round";
import { getHomeEvents } from "./_lib/home-events";
import { getHomeStandings } from "./_lib/home-standings";
import { AddMatchButton } from "./matches/_components/add-match-button";
import { AddTournamentButton } from "./tournaments/_components/add-tournament-button";

export const metadata: Metadata = createPageMetadata({
  title: "Open Caddie",
  description:
    "Track match play, skins games, and club tournaments with season-long standings.",
});

export default async function Home() {
  const [player, todayDate] = await Promise.all([
    getCurrentPlayer(),
    getPlayerToday(),
  ]);
  if (!player) {
    return (
      <PageContent>
        <StartRoundCard hasPlayed={false} />
      </PageContent>
    );
  }
  const today = toIsoDate(todayDate);

  const [activeRound, playerClubs, courses, players, clubs] = await Promise.all(
    [
      getHomeActiveRound(player.id, todayDate),
      getClubsForPlayer(player.id),
      getCoursesWithTees(),
      getAllPlayers(),
      player.platformAdmin ? getAllClubsWithSeasons() : [],
    ],
  );
  const [events, standings] = await Promise.all([
    getHomeEvents({
      playerId: player.id,
      today,
      clubIds: playerClubs.map((club) => club.id),
      activeEvent: activeRound?.event ?? null,
    }),
    Promise.all(playerClubs.map((club) => getHomeStandings(club, player.id))),
  ]);

  return (
    <PageContent>
      <div className="flex flex-col gap-3 empty:hidden">
        <PasskeySetupOffer />
        <InstallAppBanner />
      </div>

      {activeRound ? (
        <>
          <ActiveRoundCard round={activeRound} today={today} />
          <StartRoundButton variant="secondary" />
        </>
      ) : events.headline ? (
        <>
          <EventHeadlineCard event={events.headline} today={today} />
          <StartRoundButton />
        </>
      ) : (
        <StartRoundCard hasPlayed={events.hasPlayed} />
      )}

      {standings
        .filter((table) => table !== null)
        .map((table) => (
          <StandingsSection key={table.href} standings={table} />
        ))}

      <div className="grid gap-8 lg:grid-cols-2">
        <EventsSection
          title="Tournaments"
          href="/tournaments"
          events={events.tournaments}
          today={today}
          emptyMessage="No recent Tournaments."
          action={
            player.platformAdmin ? (
              <AddTournamentButton
                clubs={clubs}
                courses={courses}
                redirectOnCreate
              />
            ) : null
          }
        />
        <EventsSection
          title="Matches"
          href="/matches"
          events={events.matches}
          today={today}
          emptyMessage="No recent Matches."
          action={
            <AddMatchButton
              courses={courses}
              players={players}
              redirectOnCreate
            />
          }
        />
      </div>
    </PageContent>
  );
}
