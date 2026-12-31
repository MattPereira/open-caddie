import type { Metadata } from "next";

import { createPageMetadata } from "@/app/metadata";
import { InstallAppBanner } from "@/components/features/install-app/install-app-banner";
import { PasskeySetupOffer } from "@/components/features/passkey-prompt/passkey-setup-offer";
import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { getUnansweredAvailabilityRequests } from "@/modules/availability/server";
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
        <NothingToLeadWithCard hasPlayed={false} />
      </PageContent>
    );
  }
  const today = toIsoDate(todayDate);

  const [activeRound, playerClubs, unansweredRequests] = await Promise.all([
    getHomeActiveRound(player.id, todayDate),
    getClubsForPlayer(player.id),
    getUnansweredAvailabilityRequests(player.id, todayDate),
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

  return (
    <PageContent className={activeRound ? "max-w-5xl" : undefined}>
      <div className="flex flex-col gap-3 empty:hidden">
        <PasskeySetupOffer />
        <InstallAppBanner />
      </div>

      {activeRound && headline.event ? (
        <ActiveRoundSections activeRound={activeRound} event={headline.event} />
      ) : headline.event ? (
        <EventHeadlineCard event={headline.event} today={today} />
      ) : (
        <NothingToLeadWithCard hasPlayed={headline.hasPlayed} />
      )}

      <AvailabilitySection requests={unansweredRequests} />

      {tables.map((standings) => (
        <StandingsSection key={standings.href} standings={standings} />
      ))}
    </PageContent>
  );
}
