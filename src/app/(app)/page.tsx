import type { Metadata } from "next";

import { createPageMetadata } from "@/app/metadata";
import { InstallAppBanner } from "@/components/features/install-app/install-app-banner";
import { PasskeySetupOffer } from "@/components/features/passkey-prompt/passkey-setup-offer";
import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { getClubsForPlayer } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import {
  ActiveRoundCard,
  EventHeadlineCard,
  NothingToLeadWithCard,
} from "./_components/headline-card";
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

  const [activeRound, playerClubs] = await Promise.all([
    getHomeActiveRound(player.id, todayDate),
    getClubsForPlayer(player.id),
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

  return (
    <PageContent className={activeRound ? "max-w-5xl" : undefined}>
      <div className="flex flex-col gap-3 empty:hidden">
        <PasskeySetupOffer />
        <InstallAppBanner />
      </div>

      {activeRound && headline.event ? (
        <ActiveRoundCard
          round={activeRound}
          event={headline.event}
          today={today}
        />
      ) : headline.event ? (
        <EventHeadlineCard event={headline.event} today={today} />
      ) : (
        <NothingToLeadWithCard hasPlayed={headline.hasPlayed} />
      )}

      {standings
        .filter((table) => table !== null)
        .map((table) => (
          <StandingsSection key={table.href} standings={table} />
        ))}
    </PageContent>
  );
}
