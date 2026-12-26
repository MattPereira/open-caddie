import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { ListPageHeading } from "@/components/layout/list-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getAllClubsFull } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { ClubsBrowser } from "./_components/clubs-browser";

export const metadata: Metadata = {
  title: "Clubs",
};

export const dynamic = "force-dynamic";

export default async function ClubsPage() {
  const [clubs, currentPlayer] = await Promise.all([
    getAllClubsFull(),
    getCurrentPlayer(),
  ]);

  return (
    <PageContent>
      <ListPageHeading
        icon={appPageIcons.clubs}
        description="Select a club to see season long standings"
        create={
          currentPlayer?.platformAdmin
            ? { label: "New Club", href: "/clubs/new" }
            : null
        }
      >
        Clubs
      </ListPageHeading>
      <ClubsBrowser clubs={clubs} />
    </PageContent>
  );
}
