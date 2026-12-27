import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { ListPageHeading } from "@/components/layout/list-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getAllPlayers, getCurrentPlayer } from "@/modules/players/server";
import { PlayersBrowser } from "./_components/players-browser";

export const metadata: Metadata = {
  title: "Players",
};

export const dynamic = "force-dynamic";

export default async function PlayersPage() {
  const [players, currentPlayer] = await Promise.all([
    getAllPlayers(),
    getCurrentPlayer(),
  ]);

  return (
    <PageContent>
      <ListPageHeading
        icon={appPageIcons.players}
        count={players.length}
        create={
          currentPlayer?.platformAdmin
            ? { noun: "Player", href: "/players/new" }
            : null
        }
      >
        Players
      </ListPageHeading>
      <PlayersBrowser players={players} />
    </PageContent>
  );
}
