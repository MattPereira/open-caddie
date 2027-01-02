import type { Metadata } from "next";

import { createPageMetadata } from "@/app/metadata";
import { InstallAppBanner } from "@/components/features/install-app/install-app-banner";
import { PasskeySetupOffer } from "@/components/features/passkey-prompt/passkey-setup-offer";
import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { getPlayerAvailabilityRequests } from "@/modules/availability/server";
import { getClubsForPlayer } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { AvailabilitySection } from "./_components/availability-section";
import {
  ActiveRoundSections,
  EventHeadlineCard,
  NothingToLeadWithCard,
} from "./_components/headline";
import { StandingsSection } from "./_components/standings-section";
import { getHomeActiveRound } from "./_lib/active-round";
import { getHomeHeadline } from "./_lib/home-events";
import { getHomeStandings } from "./_lib/home-standings";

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
        <NothingToLeadWithCard hasPlayed={false} headingLevel="h1" />
      </PageContent>
    );
  }
  const today = toIsoDate(todayDate);

  const [activeRound, playerClubs, availabilityRequests] = await Promise.all([
    getHomeActiveRound(player.id, todayDate),
    getClubsForPlayer(player.id),
    getPlayerAvailabilityRequests(player.id, todayDate),
  ]);
  const [headline, standings] = await Promise.all([
    getHomeHeadline({
      playerId: player.id,
      today,
      clubIds: playerClubs.map((club) => club.id),
      activeEvent: activeRound?.event ?? null,
    }),
    Promise.all(playerClubs.map((club) => getHomeStandings(club, player.id))),
  ]);

  const tables = standings.filter((table) => table !== null);
  const isEventFirst =
    activeRound !== null ||
    headline.event?.date === today ||
    availabilityRequests.length === 0;
  const headlineLevel = isEventFirst ? "h1" : "h2";
  const availability = (
    <AvailabilitySection
      requests={availabilityRequests}
      headingLevel={isEventFirst ? "h2" : "h1"}
    />
  );

  return (
    <PageContent className={activeRound ? "max-w-5xl" : undefined}>
      <div className="flex flex-col gap-3 empty:hidden">
        <PasskeySetupOffer />
        <InstallAppBanner />
      </div>

      {isEventFirst ? null : availability}

      {activeRound && headline.event ? (
        <ActiveRoundSections activeRound={activeRound} event={headline.event} />
      ) : headline.event ? (
        <EventHeadlineCard
          event={headline.event}
          headingLevel={headlineLevel}
        />
      ) : (
        <NothingToLeadWithCard
          hasPlayed={headline.hasPlayed}
          headingLevel={headlineLevel}
        />
      )}

      {isEventFirst ? availability : null}

      {tables.map((standings) => (
        <StandingsSection key={standings.href} standings={standings} />
      ))}
    </PageContent>
  );
}
