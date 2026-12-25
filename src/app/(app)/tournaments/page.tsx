import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
import { getAllClubsWithSeasons } from "@/modules/clubs/server";
import { getCoursesWithTees } from "@/modules/courses/server";
import { getAllTournaments } from "@/modules/tournaments/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { AddTournamentButton } from "@/components/features/tournaments/add-tournament-button";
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

  const [clubs, courses] = currentPlayer?.platformAdmin
    ? await Promise.all([getAllClubsWithSeasons(), getCoursesWithTees()])
    : [[], []];

  return (
    <PageContent>
      <div className="flex items-start justify-between gap-2">
        <PageHeading
          icon={appPageIcons.tournaments}
          description="Select a tournament to see the winners"
        >
          Tournaments
        </PageHeading>
        {currentPlayer?.platformAdmin ? (
          <AddTournamentButton clubs={clubs} courses={courses} />
        ) : null}
      </div>
      <TournamentsBrowser
        tournaments={tournaments.map((tournament) => ({
          ...tournament,
          date: tournament.date.toISOString().slice(0, 10),
        }))}
      />
    </PageContent>
  );
}
