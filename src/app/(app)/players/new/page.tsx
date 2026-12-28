import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getCurrentPlayer } from "@/modules/players/server";
import { NewPlayerForm } from "./_components/new-player-form";

export const metadata: Metadata = { title: "Create Player" };

export default async function NewPlayerPage() {
  const player = await getCurrentPlayer();
  if (!player) redirect("/players");

  return (
    <PageContent className="max-w-160">
      <CreatePageHeading noun="Player" />
      <NewPlayerForm canAddPlatformAdmins={player.platformAdmin} />
    </PageContent>
  );
}
