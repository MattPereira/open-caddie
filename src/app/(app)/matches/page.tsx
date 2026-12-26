import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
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
      <PageHeading
        icon={appPageIcons.matches}
        description="Select a match to see the results"
      >
        Matches
      </PageHeading>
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
