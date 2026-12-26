import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
import { getCoursesWithTees } from "@/modules/courses/server";
import { getAllMatches } from "@/modules/matches/server";
import { getAllPlayers, getCurrentPlayer } from "@/modules/players/server";
import { AddMatchButton } from "@/components/features/matches/add-match-button";
import { MatchesBrowser } from "./_components/matches-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Matches",
};

export default async function MatchesPage() {
  const [matches, currentPlayer] = await Promise.all([
    getAllMatches(),
    getCurrentPlayer(),
  ]);

  const [courses, players] = currentPlayer
    ? await Promise.all([getCoursesWithTees(), getAllPlayers()])
    : [[], []];

  return (
    <PageContent>
      <div className="flex items-start justify-between gap-2">
        <PageHeading
          icon={appPageIcons.matches}
          description="Select a match to see the results"
        >
          Matches
        </PageHeading>
        {currentPlayer ? (
          <AddMatchButton courses={courses} players={players} />
        ) : null}
      </div>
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
