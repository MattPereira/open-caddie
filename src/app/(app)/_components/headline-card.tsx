import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { GolfBatIcon, GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { HoleScore } from "@/components/features/scores/round-scores-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActiveRound } from "../_lib/active-round";
import { JoinTournamentButton } from "../tournaments/_components/join-tournament-button";
import type { HomeEvent } from "../_lib/home-events";
import { capitalized, friendlyDate, roundProgress } from "../_lib/home-text";

export function ActiveRoundCard({
  round,
  today,
}: {
  round: ActiveRound;
  today: string;
}) {
  return (
    <CourseCard
      course={round}
      line={
        round.date === today
          ? roundProgress(round)
          : `Unfinished from ${friendlyDate(round.date, today)}`
      }
    >
      <Button asChild size="2xl">
        <Link href={round.playHref}>
          <HugeiconsIcon icon={GolfBatIcon} data-icon="inline-start" />
          {round.thru === 0 || round.nextHole == null
            ? "Play round"
            : `Score hole ${round.nextHole}`}
        </Link>
      </Button>
      {round.thru > 0 ? <ScoreStrip round={round} /> : null}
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
  const when = friendlyDate(event.date, today);
  const eventName = event.kind === "tournament" ? "Tournament" : "Match";
  const joinableId = event.joinableTournamentId;
  return (
    <CourseCard
      course={event}
      line={
        joinableId != null
          ? capitalized(when)
          : isUpcoming
            ? `You play ${when}`
            : event.viewerStrokes == null
              ? capitalized(when)
              : `You shot ${event.viewerStrokes} ${when}`
      }
    >
      <p className="flex flex-col">
        <span className="font-medium">{event.title}</span>
        <span className="text-muted-foreground">{event.detail}</span>
      </p>
      {joinableId != null ? (
        <div className="grid items-start gap-2 sm:grid-cols-2">
          <JoinTournamentButton tournamentId={joinableId} size="2xl" />
          <Button asChild size="2xl" variant="secondary">
            <Link href={event.href}>See {eventName}</Link>
          </Button>
        </div>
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
    </CourseCard>
  );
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
  line,
  children,
}: {
  course: { href: string; courseName: string; courseImgUrl: string | null };
  line: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <Link
        href={course.href}
        className="relative flex aspect-16/9 flex-col justify-end bg-hero p-4 text-white outline-none text-shadow-lg after:absolute after:inset-0 after:rounded-t-xl focus-visible:after:ring-3 focus-visible:after:ring-white focus-visible:after:ring-inset sm:aspect-21/9 sm:p-6"
      >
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
          <span className="absolute inset-0 flex items-center justify-center text-white/50">
            <HugeiconsIcon icon={GolfHoleIcon} size={48} aria-hidden />
          </span>
        )}
        <span
          aria-hidden
          className="absolute inset-0 bg-linear-to-t from-black/80 via-black/35 to-black/10"
        />
        <h1 className="relative text-2xl font-semibold text-balance sm:text-4xl">
          {course.courseName}
        </h1>
        <p className="relative text-base font-medium tabular-nums sm:text-lg">
          {line}
        </p>
      </Link>
      <div className="flex flex-col gap-3 p-3 sm:p-4">{children}</div>
    </section>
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
