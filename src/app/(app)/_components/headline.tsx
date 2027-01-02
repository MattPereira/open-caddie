import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { GolfBatIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { RoundScoresTable } from "@/components/features/scores/round-scores-table";
import { appPageIcons } from "@/components/layout/app-nav-items";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { formatNetToPar } from "@/modules/tournaments";
import type { ActiveRound } from "../_lib/active-round";
import { JoinTournamentButton } from "@/components/features/tournaments/join-tournament-button";
import type { EventStatus } from "../_lib/event-status";
import type { HomeEvent, HomeLeader } from "../_lib/home-events";
import { HomeCard } from "./home-card";
import { HomeCardHead } from "./home-card-head";
import { HomeSection } from "./home-section";
import { PlayerFace } from "./player-face";
import { RankedRows } from "./ranked-rows";
import { SeeButton } from "./see-button";

const FACE_LIMIT = 5;

export function ActiveRoundSections({
  activeRound: { round, playHref },
  event,
}: {
  activeRound: ActiveRound;
  event: HomeEvent;
}) {
  const isStarted = round.recordedStrokesCount > 0;
  return (
    <>
      <EventCard
        event={event}
        headingLevel="h1"
        action={
          <Button asChild size="2xl">
            <Link href={playHref}>
              <HugeiconsIcon icon={GolfBatIcon} data-icon="inline-start" />
              {isStarted ? "Finish your round" : "Play round"}
            </Link>
          </Button>
        }
      />
      {isStarted ? (
        <HomeSection title="Round in Progress">
          <RoundScoresTable rounds={[round]} course={round.course} />
        </HomeSection>
      ) : null}
    </>
  );
}

export function EventHeadlineCard({
  event,
  headingLevel,
}: {
  event: HomeEvent;
  headingLevel: "h1" | "h2";
}) {
  return (
    <EventCard
      event={event}
      headingLevel={headingLevel}
      action={
        event.joinableTournamentId != null ? (
          <JoinTournamentButton
            tournamentId={event.joinableTournamentId}
            size="2xl"
          />
        ) : (
          <SeeEventButton event={event} />
        )
      }
    />
  );
}

function SeeEventButton({ event }: { event: HomeEvent }) {
  return (
    <SeeButton
      href={event.href}
      text={
        event.status === "completed" ? "See results" : `See ${eventName(event)}`
      }
    />
  );
}

function eventName({ kind }: HomeEvent) {
  return kind === "tournament" ? "Tournament" : "Match";
}

export function NothingToLeadWithCard({
  hasPlayed,
  headingLevel: Heading,
}: {
  hasPlayed: boolean;
  headingLevel: "h1" | "h2";
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <Heading className="text-2xl font-semibold">
          {hasPlayed ? "Ready to play?" : "Play your first Round"}
        </Heading>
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

const statusBadges = {
  upcoming: { label: "Upcoming", variant: "secondary" },
  today: { label: "Today", variant: "secondary" },
  inProgress: { label: "In progress", variant: "default" },
  completed: { label: "Completed", variant: "secondary" },
} satisfies Record<
  EventStatus,
  { label: string; variant: ComponentProps<typeof Badge>["variant"] }
>;

function EventCard({
  event,
  headingLevel,
  action,
}: {
  event: HomeEvent;
  headingLevel: "h1" | "h2";
  action: ReactNode;
}) {
  const status = statusBadges[event.status];
  const isTournament = event.kind === "tournament";
  const subtitle = isTournament ? event.title : event.courseName;
  return (
    <HomeSection title={eventName(event)} headingLevel={headingLevel}>
      <HomeCard
        href={event.href}
        hero={
          <HomeCardHead
            logo={event.clubLogo}
            fallbackIcon={
              event.kind === "match" ? appPageIcons.matches : undefined
            }
            title={
              isTournament ? (
                <span className="block truncate">{event.courseName}</span>
              ) : (
                event.title
              )
            }
          >
            <p className={event.clubLogo ? "sr-only" : "truncate"}>
              {subtitle}
            </p>
            <p className="mt-1 flex items-center gap-2 tabular-nums">
              {formatDate(event.date, "shorter")}
              <Badge variant={status.variant}>{status.label}</Badge>
            </p>
          </HomeCardHead>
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
      <p className="min-w-0 flex-1">{event.detail}</p>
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
