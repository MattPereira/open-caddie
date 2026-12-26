import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { ListPageHeading } from "@/components/layout/list-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getAllTournaments } from "@/modules/tournaments/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { TournamentsBrowser } from "./_components/tournaments-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tournaments",
};

export default async function TournamentsPage() {
  const [tournaments, currentPlayer] = await Promise.all([
    getAllTournaments(),
    getCurrentPlayer(),
  ]);

  return (
    <PageContent>
      <ListPageHeading
        icon={appPageIcons.tournaments}
        description="Select a tournament to see the winners"
        create={
          currentPlayer?.platformAdmin
            ? { label: "New Tournament", href: "/tournaments/new" }
            : null
        }
      >
        Tournaments
      </ListPageHeading>
      <TournamentsBrowser
        tournaments={tournaments.map((tournament) => ({
          ...tournament,
          date: tournament.date.toISOString().slice(0, 10),
        }))}
      />
    </PageContent>
  );
}
