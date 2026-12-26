import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { ListPageHeading } from "@/components/layout/list-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getAllMatches } from "@/modules/matches/server";
import { MatchesBrowser } from "./_components/matches-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Matches",
};

export default async function MatchesPage() {
  const matches = await getAllMatches();

  return (
    <PageContent>
      <ListPageHeading
        icon={appPageIcons.matches}
        description="Select a match to see the results"
        create={{ label: "New Match", href: "/matches/new" }}
      >
        Matches
      </ListPageHeading>
      <MatchesBrowser
        matches={matches.map(
          ({ id, format, date, courseName, courseImgUrl, playerCount }) => ({
            id,
            format,
            date: date.toISOString().slice(0, 10),
            courseName,
            courseImgUrl,
            playerCount,
          }),
        )}
      />
    </PageContent>
  );
}
