import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChampionIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { CourseHero } from "@/components/features/courses/course-hero";
import { GreeniesTabContent } from "./_components/greenies-tab-content";
import { PlayRoundButton } from "@/components/features/rounds/play-round-button";
import { CourseRecords } from "@/components/features/course-records/course-records";
import { CourseRecordsDialog } from "@/components/features/course-records/course-records-dialog";
import { RoundsTabContent } from "@/components/features/scores/rounds-tab-content";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UrlTabs } from "@/components/generic/url-tabs";
import { findPlayerRound } from "@/modules/rounds";
import {
  isTournamentJoinable,
  getEventRoundAccess,
} from "@/modules/rounds/server";
import { getPlayerToday } from "@/lib/dates/server";
import { getTournamentById } from "@/modules/tournaments/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { createPageMetadata } from "@/app/metadata";
import { formatDate } from "@/lib/dates";
import { PageContent } from "@/components/layout/page-content";
import { UploadScorecardButton } from "@/components/features/scorecard-import/upload-scorecard-button";
import { EditTournamentLink } from "./_components/edit-tournament-link";
import { JoinTournamentButton } from "@/components/features/tournaments/join-tournament-button";
import { WinnersTabContent } from "./_components/winners-tab-content";

type TournamentPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const dynamic = "force-dynamic";

const tournamentTabValues = ["rounds", "greenies", "winners"] as const;

export async function generateMetadata({
  params,
}: TournamentPageProps): Promise<Metadata> {
  const tournament = await getTournamentFromParams(params);

  return createPageMetadata({
    title: tournament?.clubName ?? "Tournament",
    description: tournament
      ? `${tournament.clubName} tournament at ${tournament.courseName ?? "the course"} on ${formatDate(tournament.date, "short")}.`
      : "Tournament details on Open Caddie.",
  });
}

export default async function TournamentPage({ params }: TournamentPageProps) {
  const [{ id }, currentPlayer, today] = await Promise.all([
    params,
    getCurrentPlayer(),
    getPlayerToday(),
  ]);

  const tournamentId = Number(id);
  if (!Number.isInteger(tournamentId) || tournamentId <= 0) notFound();

  const [tournament, eventAccess, canJoin] = await Promise.all([
    getTournamentById(tournamentId),
    currentPlayer
      ? getEventRoundAccess(currentPlayer.id, "tournament", tournamentId)
      : null,
    currentPlayer
      ? isTournamentJoinable(currentPlayer.id, tournamentId, today)
      : false,
  ]);

  if (!tournament) notFound();
  const currentPlayerRound = findPlayerRound(
    tournament.rounds,
    currentPlayer?.id,
  );

  return (
    <PageContent className="max-w-5xl">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-semibold tracking-normal">
              Tournament
            </h1>
            {currentPlayer?.platformAdmin ? (
              <EditTournamentLink href={`/tournaments/${tournament.id}/edit`} />
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {tournament.clubName} · Season {tournament.season}
          </p>
        </div>
        <CourseHero
          courseName={tournament.courseName}
          courseImgUrl={tournament.courseImgUrl}
          date={tournament.date}
        />
        <div className="grid auto-cols-fr grid-flow-col gap-3">
          <CourseRecordsDialog
            courseName={tournament.courseName}
            trigger={
              <Button variant="secondary" size="xl" className="w-full min-w-0">
                <HugeiconsIcon icon={ChampionIcon} data-icon="inline-start" />
                Course records
              </Button>
            }
          >
            <CourseRecords courseId={tournament.courseId} variant="tabs" />
          </CourseRecordsDialog>
          {currentPlayerRound ? (
            <PlayRoundButton
              href={`/rounds/${currentPlayerRound.id}/play`}
              className="w-full min-w-0 sm:w-full"
            />
          ) : canJoin ? (
            <JoinTournamentButton
              tournamentId={tournament.id}
              size="xl"
              className="min-w-0"
            />
          ) : null}
        </div>
      </div>

      <UrlTabs
        defaultValue="rounds"
        values={tournamentTabValues}
        className="w-full"
      >
        <TabsList className="mb-3 h-10! w-full p-1 sm:w-fit">
          <TabsTrigger
            value="rounds"
            className="flex-1 px-5 py-2 text-base sm:flex-none"
          >
            Rounds
          </TabsTrigger>
          <TabsTrigger
            value="greenies"
            className="flex-1 px-5 py-2 text-base sm:flex-none"
          >
            Greenies
          </TabsTrigger>
          <TabsTrigger
            value="winners"
            className="flex-1 px-5 py-2 text-base sm:flex-none"
          >
            Winners
          </TabsTrigger>
        </TabsList>

        <RoundsTabContent
          editAccess={eventAccess}
          emptyMessage="No rounds have been recorded for this tournament."
          rounds={tournament.rounds}
          course={tournament.course}
          viewerRoundId={currentPlayerRound?.id}
        >
          {eventAccess?.canImportScorecard ? (
            <div className="flex flex-wrap gap-2">
              <UploadScorecardButton
                href={`/tournaments/${tournament.id}/upload-scorecard`}
                className="w-full sm:w-auto"
              />
            </div>
          ) : null}
        </RoundsTabContent>
        <GreeniesTabContent
          emptyMessage="No greenies have been recorded for this tournament."
          greenies={tournament.greenies}
        />
        <WinnersTabContent
          rounds={tournament.rounds}
          greenies={tournament.greenies}
        />
      </UrlTabs>
    </PageContent>
  );
}

async function getTournamentFromParams(params: TournamentPageProps["params"]) {
  const { id } = await params;
  const tournamentId = Number(id);

  if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
    return null;
  }

  return getTournamentById(tournamentId);
}
