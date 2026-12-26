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

export function ActiveRoundCard({
  round,
  event,
  today,
}: {
  round: ActiveRound;
  event: HomeEvent;
  today: string;
}) {
  return (
    <>
      <YourRound
        activeRound={round}
        note={round.date === today ? null : "Unfinished"}
      />
      <EventCard
        course={round}
        event={event}
        action={<SeeButton href={round.href}>See {eventName(event)}</SeeButton>}
      />
    </>
  );
}

function YourRound({
  activeRound: { round, playHref },
  note,
}: {
  activeRound: ActiveRound;
  note: string | null;
}) {
  const isStarted = round.recordedStrokesCount > 0;
  const playButton = (
    <Button asChild size="2xl" className="w-full">
      <Link href={playHref}>
        <HugeiconsIcon icon={GolfBatIcon} data-icon="inline-start" />
        {isStarted ? "Finish your round" : "Play round"}
      </Link>
    </Button>
  );
  return (
    <HomeSection title="Your Round" note={note}>
      {isStarted ? (
        <RoundScoresTable
          rounds={[round]}
          course={round.course}
          footer={playButton}
        />
      ) : (
        playButton
      )}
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
      course={event}
      event={event}
      action={
        event.joinableTournamentId != null ? (
          <JoinTournamentButton
            tournamentId={event.joinableTournamentId}
            size="2xl"
          />
        ) : (
          <SeeButton href={event.href}>
            {isUpcoming ? `See ${eventName(event)}` : "See results"}
          </SeeButton>
        )
      }
    />
  );
}

function SeeButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild size="2xl" variant="secondary">
      <Link href={href}>{children}</Link>
    </Button>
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
        <Link href="/matches/new">New Match</Link>
      </Button>
    </section>
  );
}

function EventCard({
  course,
  event,
  action,
}: {
  course: {
    href: string;
    courseName: string;
    courseImgUrl: string | null;
    date: string;
  };
  event: HomeEvent;
  action: ReactNode;
}) {
  return (
    <HomeSection title={eventName(event)} headingLevel="h1">
      <HomeCard
        href={course.href}
        hero={
          <CourseHero
            courseName={course.courseName}
            courseImgUrl={course.courseImgUrl}
            date={course.date}
            clubName={event.kind === "tournament" ? event.title : undefined}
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
