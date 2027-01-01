"use client";

import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { answerAvailabilityRequest } from "@/app/(app)/clubs/actions";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  fullestDay,
  groupIntoWeekends,
  headcount,
  monthsOf,
} from "@/modules/availability";
import type { AvailabilityRequestView } from "@/modules/availability/server";

type Viewer = NonNullable<AvailabilityRequestView["viewer"]>;
type RequestDay = AvailabilityRequestView["days"][number];

export function AvailabilityGrid({
  clubName,
  request,
}: {
  clubName: string;
  request: AvailabilityRequestView;
}) {
  return request.viewer ? (
    <MyDays request={request} viewer={request.viewer} />
  ) : (
    <>
      <h1 className="text-2xl font-semibold">
        Who can play in {monthsOf(request.days)}
      </h1>
      <WhoCanPlay request={request} />
      <p>
        Only {clubName}&apos;s Club Members and past Guests can add their days.
      </p>
      <BottomBar>
        <HomeButton />
      </BottomBar>
    </>
  );
}

function MyDays({
  request,
  viewer,
}: {
  request: AvailabilityRequestView;
  viewer: Viewer;
}) {
  const [picked, setPicked] = useState(viewer.canPlayDays);
  const [isJustSaved, setIsJustSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isSaved = viewer.hasAnswered && hasSameDays(picked, viewer.canPlayDays);

  const pick = (change: (days: string[]) => string[]) => {
    setIsJustSaved(false);
    setPicked(change);
  };
  const toggle = (day: string) =>
    pick((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
    );
  const toggleAll = (column: string[]) =>
    pick((days) => {
      const others = days.filter((d) => !column.includes(d));
      return column.every((d) => days.includes(d))
        ? others
        : [...others, ...column];
    });
  const save = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await answerAvailabilityRequest({
          requestId: request.id,
          canPlayDays: picked,
        });
        startTransition(() =>
          result.ok ? setIsJustSaved(true) : setError(result.error),
        );
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError("We couldn't save your days. Please try again.");
      }
    });
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Your Availability</h1>
        {viewer.hasAnswered ? null : <p>Tap the days you can play.</p>}
      </div>
      <Weekends
        days={request.days}
        header={(weekday, column) => (
          <Button
            variant="outline"
            size="xl"
            disabled={isPending}
            aria-pressed={column.every((day) => picked.includes(day))}
            className="hover:not-aria-pressed:bg-background aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground dark:aria-pressed:bg-primary"
            onClick={() => toggleAll(column)}
          >
            {weekday}s
          </Button>
        )}
      >
        {(day) => {
          const isPicked = picked.includes(day.day);
          return (
            <DayTile
              day={day.day}
              count={headcount(day, { playerId: viewer.playerId, isPicked })}
              isPicked={isPicked}
              disabled={isPending}
              onClick={() => toggle(day.day)}
            />
          );
        }}
      </Weekends>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Who can play</h2>
        <WhoCanPlay request={request} />
      </section>
      <BottomBar>
        {isSaved ? (
          <HomeButton takesFocus={isJustSaved} />
        ) : (
          <Button
            size="2xl"
            variant={picked.length === 0 ? "outline" : "default"}
            className="whitespace-normal"
            disabled={isPending}
            onClick={save}
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            {picked.length === 0 ? "I can't play any of these" : "Save"}
          </Button>
        )}
        <FieldError
          className="text-base"
          errors={error && !isSaved ? [{ message: error }] : []}
        />
      </BottomBar>
    </>
  );
}

function WhoCanPlay({
  request: { days, answeredCount, askedCount },
}: {
  request: AvailabilityRequestView;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-base text-muted-foreground">
        {answeredCount} of {askedCount} players have answered so far
      </p>
      <Accordion
        type="single"
        collapsible
        defaultValue={fullestDay(days)?.day}
        className="rounded-xl border bg-card px-4"
      >
        {days.map((day) => (
          <AccordionItem
            key={day.day}
            value={day.day}
            className="scroll-mb-24"
            onAnimationEnd={({ currentTarget }) => {
              if (currentTarget.dataset.state === "open") {
                currentTarget.scrollIntoView({
                  block: "nearest",
                  behavior: "smooth",
                });
              }
            }}
          >
            <AccordionTrigger className="min-h-14 items-center gap-3 text-lg">
              {formatDate(day.day, "weekdayMonthDay")}
              <span className="flex-1 text-right text-base font-normal text-muted-foreground tabular-nums">
                {playersText(headcount(day))}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-4 text-lg">
              <PlayerNames players={day.canPlay} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t bg-background px-4 py-3 sm:-mx-px sm:px-px">
      {children}
    </div>
  );
}

function HomeButton({ takesFocus = false }: { takesFocus?: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);

  return (
    <Button asChild size="2xl">
      <Link ref={ref} href="/">
        Go to Home
      </Link>
    </Button>
  );
}

function Weekends({
  days,
  header,
  children,
}: {
  days: RequestDay[];
  header: (weekday: string, column: string[]) => React.ReactNode;
  children: (day: RequestDay) => React.ReactNode;
}) {
  const weekends = groupIntoWeekends(days);
  const columns = [
    { weekday: "Saturday", days: weekends.map((w) => w.saturday) },
    { weekday: "Sunday", days: weekends.map((w) => w.sunday) },
  ].map((column) => ({
    weekday: column.weekday,
    days: column.days.flatMap((day) => (day ? [day.day] : [])),
  }));

  return (
    <div className="grid grid-cols-2 gap-2">
      {columns.map((column) => (
        <Fragment key={column.weekday}>
          {column.days.length > 0 ? (
            header(column.weekday, column.days)
          ) : (
            <WeekdayName>{column.weekday}</WeekdayName>
          )}
        </Fragment>
      ))}
      {weekends.map(({ starts, saturday, sunday }) => (
        <Fragment key={starts}>
          {saturday ? children(saturday) : <span />}
          {sunday ? children(sunday) : <span />}
        </Fragment>
      ))}
    </div>
  );
}

function WeekdayName({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex items-center justify-center rounded-lg bg-muted py-1.5 text-base font-medium text-muted-foreground">
      {children}
    </span>
  );
}

function DayTile({
  day,
  count,
  isPicked,
  disabled,
  onClick,
}: {
  day: string;
  count: number;
  isPicked: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${formatDate(day, "weekdayMonthDay")}, ${count} can play${isPicked ? ", including you" : ""}`}
      aria-pressed={isPicked}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        isPicked
          ? "border-transparent bg-primary text-primary-foreground"
          : "border-border dark:border-input dark:bg-input/30",
      )}
    >
      <span className="text-2xl font-semibold">
        {formatDate(day, "monthDay")}
      </span>
      <span className={cn("text-base", !isPicked && "opacity-80")}>
        {playersText(count)}
      </span>
    </button>
  );
}

function PlayerNames({ players }: { players: RequestDay["canPlay"] }) {
  if (players.length === 0) return <p>Nobody yet</p>;
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
      {players.map(({ playerId, name, enteredBy }) => (
        <li key={playerId} className="leading-snug">
          {name}
          {enteredBy ? (
            <span className="block text-base text-muted-foreground">
              entered by {enteredBy}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function playersText(count: number) {
  return `${count} ${count === 1 ? "player" : "players"}`;
}

function hasSameDays(a: string[], b: string[]) {
  return a.length === b.length && a.every((day) => b.includes(day));
}
