import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { GolfBatIcon, GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { HoleScore } from "@/components/features/scores/round-scores-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatNetToPar } from "@/modules/tournaments";
import type { ActiveRound } from "../_lib/active-round";
import { JoinTournamentButton } from "../tournaments/_components/join-tournament-button";
import type { HomeEvent, HomeLeader } from "../_lib/home-events";
import { capitalized, friendlyDate, roundProgress } from "../_lib/home-text";

const FACE_LIMIT = 5;

export function ActiveRoundCard({
  round,
  event,
  today,
}: {
  round: ActiveRound;
  event: HomeEvent | null;
  today: string;
}) {
  const when = friendlyDate(round.date, today);
  return (
    <CourseCard
      course={round}
      title={event?.title ?? round.courseName}
      line={[
        round.date === today ? capitalized(when) : `Unfinished from ${when}`,
        event ? ` at ${round.courseName}` : "",
      ].join("")}
    >
      {event ? <EventField event={event} /> : null}
      <CardFooter>
        <Button asChild size="2xl">
          <Link href={round.playHref}>
            <HugeiconsIcon icon={GolfBatIcon} data-icon="inline-start" />
            {round.thru === 0 || round.nextHole == null
              ? "Play round"
              : `Score hole ${round.nextHole}`}
          </Link>
        </Button>
        {round.thru > 0 ? (
          <>
            <p className="font-medium tabular-nums">{roundProgress(round)}</p>
            <ScoreStrip round={round} />
          </>
        ) : null}
      </CardFooter>
    </CourseCard>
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
  const eventName = event.kind === "tournament" ? "Tournament" : "Match";
  return (
    <CourseCard
      course={event}
      title={event.title}
      line={`${eventLine(event, today)} at ${event.courseName}`}
    >
      <EventField event={event} />
      <CardFooter>
        {event.joinableTournamentId != null ? (
          <JoinTournamentButton
            tournamentId={event.joinableTournamentId}
            size="2xl"
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              asChild
              size="2xl"
              variant={isUpcoming ? "default" : "secondary"}
            >
              <Link href={event.href}>
                {isUpcoming ? `See ${eventName}` : "See results"}
              </Link>
            </Button>
            <StartRoundButton variant={isUpcoming ? "secondary" : "default"} />
          </div>
        )}
      </CardFooter>
    </CourseCard>
  );
}

function eventLine(event: HomeEvent, today: string) {
  const when = friendlyDate(event.date, today);
  if (event.joinableTournamentId != null) return capitalized(when);
  if (event.date > today) return `You play ${when}`;
  return event.viewerStrokes == null
    ? capitalized(when)
    : `You shot ${event.viewerStrokes} ${when}`;
}

export function StartRoundCard({ hasPlayed }: { hasPlayed: boolean }) {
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
      <StartRoundButton />
    </section>
  );
}

function StartRoundButton({
  variant = "default",
}: {
  variant?: "default" | "secondary";
}) {
  return (
    <Button asChild size="2xl" variant={variant}>
      <Link href="/rounds/new">
        <HugeiconsIcon icon={GolfBatIcon} data-icon="inline-start" />
        Start a Round
      </Link>
    </Button>
  );
}

function CourseCard({
  course,
  title,
  line,
  children,
}: {
  course: { href: string; courseImgUrl: string | null };
  title: string;
  line: string;
  children: ReactNode;
}) {
  return (
    <section className="divide-y overflow-hidden rounded-xl border bg-card">
      <Link
        href={course.href}
        className="block outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="relative flex aspect-5/2 items-center justify-center bg-hero sm:aspect-3/1">
          {course.courseImgUrl ? (
            <Image
              src={course.courseImgUrl}
              alt=""
              fill
              sizes="(min-width: 896px) 832px, 100vw"
              preload
              className="object-cover"
            />
          ) : (
            <HugeiconsIcon
              icon={GolfHoleIcon}
              size={48}
              className="text-white/50"
              aria-hidden
            />
          )}
        </span>
        <span className="flex flex-col gap-1 p-3 sm:p-4">
          <h1 className="text-2xl font-semibold text-balance">{title}</h1>
          <span className="text-muted-foreground tabular-nums">{line}</span>
        </span>
      </Link>
      {children}
    </section>
  );
}

function CardFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 p-3 sm:p-4">{children}</div>;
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
      <span className="min-w-0 truncate">{event.detail}</span>
    </div>
  );
}

function Leaders({ leaders }: { leaders: HomeLeader[] }) {
  return (
    <ol aria-label="Tournament Leaderboard" className="divide-y">
      {leaders.map((leader, index) => (
        <li
          key={leader.playerId}
          className={cn(
            "grid min-h-14 grid-cols-[2rem_2.5rem_1fr_auto] items-center gap-3 px-3 py-2",
            leader.isViewer && "bg-primary/10 font-semibold dark:bg-primary/25",
          )}
        >
          <span className="text-center tabular-nums">{index + 1}</span>
          <PlayerFace player={leader} />
          <span className="truncate">
            {leader.name}
            {leader.isViewer ? " (you)" : ""}
          </span>
          <span className="-ml-1 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-sm text-muted-foreground">
              {leader.isComplete ? "final" : `thru ${leader.thru}`}
            </span>
            <span className="min-w-10 text-right text-lg">
              <span className="sr-only">Net to Par </span>
              {formatNetToPar(leader.netToPar)}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function PlayerFace({ player }: { player: HomeEvent["players"][number] }) {
  return (
    <Avatar className="size-10">
      {player.image ? <AvatarImage src={player.image} alt="" /> : null}
      <AvatarFallback>{player.initials}</AvatarFallback>
    </Avatar>
  );
}

function ScoreStrip({ round }: { round: ActiveRound }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 sm:gap-4">
      {[round.holes.slice(0, 9), round.holes.slice(9)].map((nine) => (
        <ol key={nine[0]?.hole} className="grid grid-cols-9">
          {nine.map((hole) => (
            <li
              key={hole.hole}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md py-1.5",
                hole.hole === round.nextHole &&
                  "bg-primary/10 dark:bg-primary/25",
              )}
            >
              <span className="text-xs text-muted-foreground tabular-nums">
                <span className="sr-only">Hole </span>
                {hole.hole}
              </span>
              <HoleScore
                score={hole.strokes}
                par={hole.par}
                showSymbol
                size="sm"
              />
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}
