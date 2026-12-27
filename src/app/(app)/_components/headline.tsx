import type { ReactNode } from "react";
import Link from "next/link";
import { GolfBatIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { CourseHero } from "@/components/features/courses/course-hero";
import { RoundScoresTable } from "@/components/features/scores/round-scores-table";
import { Button } from "@/components/ui/button";
import { formatNetToPar } from "@/modules/tournaments";
import type { ActiveRound } from "../_lib/active-round";
import { JoinTournamentButton } from "@/components/features/tournaments/join-tournament-button";
import type { HomeEvent, HomeLeader } from "../_lib/home-events";
import { HomeCard } from "./home-card";
import { HomeSection } from "./home-section";
import { PlayerFace } from "./player-face";
import { RankedRows } from "./ranked-rows";

const FACE_LIMIT = 5;

export function ActiveRoundSections({
  activeRound,
  event,
}: {
  activeRound: ActiveRound;
  event: HomeEvent;
}) {
  return (
    <>
      <YourRound activeRound={activeRound} />
      <EventCard
        href={activeRound.href}
        hero={activeRound}
        event={event}
        headingLevel="h2"
        link={{ href: activeRound.href, text: `See ${eventName(event)}` }}
      />
    </>
  );
}

function YourRound({
  activeRound: { round, playHref },
}: {
  activeRound: ActiveRound;
}) {
  const isStarted = round.recordedStrokesCount > 0;
  return (
    <HomeSection
      title={isStarted ? "Round in Progress" : "Your Round"}
      headingLevel="h1"
    >
      {isStarted ? (
        <RoundScoresTable rounds={[round]} course={round.course} />
      ) : null}
      <Button asChild size="2xl" className="w-full">
        <Link href={playHref}>
          <HugeiconsIcon icon={GolfBatIcon} data-icon="inline-start" />
          {isStarted ? "Finish your round" : "Play round"}
        </Link>
      </Button>
    </HomeSection>
  );
}

export function EventHeadlineCard({
  event,
  today,
}: {
  event: HomeEvent;
  today: string;
}) {
  const isUpcoming = event.date > today;
  return (
    <EventCard
      href={event.href}
      hero={event}
      event={event}
      headingLevel="h1"
      action={
        event.joinableTournamentId != null ? (
          <JoinTournamentButton
            tournamentId={event.joinableTournamentId}
            size="2xl"
          />
        ) : null
      }
      link={
        event.joinableTournamentId == null
          ? {
              href: event.href,
              text: isUpcoming ? `See ${eventName(event)}` : "See results",
            }
          : undefined
      }
    />
  );
}

function eventName({ kind }: HomeEvent) {
  return kind === "tournament" ? "Tournament" : "Match";
}

export function NothingToLeadWithCard({ hasPlayed }: { hasPlayed: boolean }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">
          {hasPlayed ? "Ready to play?" : "Play your first Round"}
        </h1>
        <p className="text-muted-foreground">
          {hasPlayed
            ? "Your Tournaments and Matches will show up here."
            : "Your scores, results and Standings will show up here."}
        </p>
      </div>
      <Button asChild size="2xl">
        <Link href="/matches/new">Create Match</Link>
      </Button>
    </section>
  );
}

function EventCard({
  href,
  hero,
  event,
  headingLevel,
  link,
  action,
}: {
  href: string;
  hero: { courseName: string; courseImgUrl: string | null; date: string };
  event: HomeEvent;
  headingLevel: "h1" | "h2";
  link?: { href: string; text: string };
  action?: ReactNode;
}) {
  return (
    <HomeSection
      title={eventName(event)}
      headingLevel={headingLevel}
      link={link}
    >
      <HomeCard
        href={href}
        hero={
          <CourseHero
            courseName={hero.courseName}
            courseImgUrl={hero.courseImgUrl}
            date={hero.date}
            overline={event.kind === "tournament" ? event.title : undefined}
            className="rounded-none"
          />
        }
        action={action}
      >
        <EventField event={event} />
      </HomeCard>
    </HomeSection>
  );
}

function EventField({ event }: { event: HomeEvent }) {
  if (event.leaders.length > 0) return <Leaders leaders={event.leaders} />;
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2 sm:px-4">
      {event.players.length > 0 ? (
        <span className="flex gap-1">
          {event.players.slice(0, FACE_LIMIT).map((player) => (
            <PlayerFace key={player.playerId} player={player} />
          ))}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        {event.kind === "match" ? (
          <p className="font-medium text-balance">{event.title}</p>
        ) : null}
        <p className={event.kind === "match" ? "text-sm" : undefined}>
          {event.detail}
        </p>
      </div>
      {event.viewerStrokes != null ? (
        <span className="shrink-0 text-sm tabular-nums">
          shot {event.viewerStrokes}
        </span>
      ) : null}
    </div>
  );
}

function Leaders({ leaders }: { leaders: HomeLeader[] }) {
  return (
    <RankedRows
      label="Tournament Leaderboard"
      rows={leaders.map((leader) => ({
        ...leader,
        value: (
          <>
            <span className="sr-only">Net to Par </span>
            {formatNetToPar(leader.netToPar)}
          </>
        ),
      }))}
    />
  );
}
