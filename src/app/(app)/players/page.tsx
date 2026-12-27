import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
import { getAllPlayers, getCurrentPlayer } from "@/modules/players/server";
import { CreatePlayerButton } from "./_components/create-player-button";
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
      <PageHeading
        icon={appPageIcons.players}
        count={players.length}
        action={currentPlayer?.platformAdmin ? <CreatePlayerButton /> : null}
      >
        Players
      </PageHeading>
      <PlayersBrowser players={players} />
    </PageContent>
  );
}
