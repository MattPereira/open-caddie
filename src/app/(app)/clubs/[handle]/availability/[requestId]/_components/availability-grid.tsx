"use client";

import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

import { answerAvailabilityRequest } from "@/app/(app)/clubs/actions";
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
type Step = {
  isAnswering: boolean;
  reachedBy: "opening" | "saving" | "changing" | "cancelling";
};

export function AvailabilityGrid({
  clubName,
  request,
}: {
  clubName: string;
  request: AvailabilityRequestView;
}) {
  const { viewer } = request;
  const [{ isAnswering, reachedBy }, setStep] = useState<Step>({
    isAnswering: viewer?.hasAnswered === false,
    reachedBy: "opening",
  });
  const takesFocus = reachedBy !== "opening";

  return viewer && isAnswering ? (
    <AnswerDays
      request={request}
      viewer={viewer}
      takesFocus={takesFocus}
      onSaved={() => setStep({ isAnswering: false, reachedBy: "saving" })}
      onCancel={() => setStep({ isAnswering: false, reachedBy: "cancelling" })}
    />
  ) : (
    <WhoCanPlay
      clubName={clubName}
      request={request}
      takesFocus={takesFocus}
      isJustSaved={reachedBy === "saving"}
      onChangeDays={() => setStep({ isAnswering: true, reachedBy: "changing" })}
    />
  );
}

function AnswerDays({
  request,
  viewer,
  takesFocus,
  onSaved,
  onCancel,
}: {
  request: AvailabilityRequestView;
  viewer: Viewer;
  takesFocus: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState(viewer.canPlayDays);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggle = (day: string) =>
    setPicked((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
    );
  const toggleAll = (column: string[]) =>
    setPicked((days) => {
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
        startTransition(() => (result.ok ? onSaved() : setError(result.error)));
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError("We couldn't save your days. Please try again.");
      }
    });
  };

  return (
    <>
      <Heading request={request} takesFocus={takesFocus}>
        Tap the days you can play
      </Heading>
      <Weekends
        days={request.days}
        header={(weekday, column) => (
          <Button
            variant="secondary"
            size="xl"
            disabled={isPending}
            aria-pressed={column.every((day) => picked.includes(day))}
            className="aria-pressed:bg-primary aria-pressed:text-primary-foreground"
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
              isMine={isPicked}
              isPressed={isPicked}
              disabled={isPending}
              onClick={() => toggle(day.day)}
            />
          );
        }}
      </Weekends>
      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t bg-background px-4 py-3 sm:-mx-px sm:px-px">
        <div className="flex gap-2">
          {viewer.hasAnswered ? (
            <Button
              variant="secondary"
              size="2xl"
              disabled={isPending}
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : null}
          <Button
            size="2xl"
            variant={picked.length === 0 ? "outline" : "default"}
            className="min-w-0 flex-1 whitespace-normal"
            disabled={isPending}
            onClick={save}
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            {picked.length === 0 ? "I can't play any of these" : "Save"}
          </Button>
        </div>
        <FieldError
          className="text-base"
          errors={error ? [{ message: error }] : []}
        />
      </div>
    </>
  );
}

function WhoCanPlay({
  clubName,
  request,
  takesFocus,
  isJustSaved,
  onChangeDays,
}: {
  clubName: string;
  request: AvailabilityRequestView;
  takesFocus: boolean;
  isJustSaved: boolean;
  onChangeDays: () => void;
}) {
  const { days, viewer } = request;
  const [tappedDay, setTappedDay] = useState<string | null>(null);
  const open = days.find(({ day }) => day === tappedDay) ?? fullestDay(days);
  const namesRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (tappedDay) {
      namesRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [tappedDay]);

  return (
    <>
      <Heading
        request={request}
        takesFocus={takesFocus}
        isJustSaved={isJustSaved}
      >
        Who can play in {monthsOf(days)}
      </Heading>
      <Weekends
        days={days}
        header={(weekday) => <WeekdayName>{weekday}</WeekdayName>}
      >
        {(day) => (
          <DayTile
            day={day.day}
            count={headcount(day)}
            isMine={day.canPlay.some((p) => p.playerId === viewer?.playerId)}
            isPressed={day === open}
            className="aria-pressed:ring-3 aria-pressed:ring-primary aria-pressed:ring-offset-2 aria-pressed:ring-offset-background"
            onClick={() => setTappedDay(day.day)}
          />
        )}
      </Weekends>
      {open ? (
        <section
          ref={namesRef}
          aria-live="polite"
          className="flex scroll-mb-4 flex-col gap-3 rounded-lg bg-muted p-4"
        >
          <h2 className="text-xl font-semibold">
            {formatDate(open.day, "weekdayMonthDay")}
          </h2>
          <PlayerNames players={open.canPlay} />
        </section>
      ) : null}
      {viewer ? (
        <Button variant="secondary" size="2xl" onClick={onChangeDays}>
          Change my days
        </Button>
      ) : (
        <p>
          Only {clubName}&apos;s Club Members and past Guests can add their
          days.
        </p>
      )}
    </>
  );
}

function Heading({
  request: { answeredCount, askedCount },
  takesFocus,
  isJustSaved = false,
  children,
}: {
  request: AvailabilityRequestView;
  takesFocus: boolean;
  isJustSaved?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);

  return (
    <div className="flex flex-col gap-1">
      <h1
        ref={ref}
        tabIndex={-1}
        className="scroll-mt-20 text-2xl font-semibold outline-none"
      >
        {children}
      </h1>
      <p>
        {isJustSaved ? <span className="font-semibold">Saved. </span> : null}
        {answeredCount} of {askedCount} have answered
      </p>
    </div>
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
  isMine,
  isPressed,
  className,
  disabled,
  onClick,
}: {
  day: string;
  count: number;
  isMine: boolean;
  isPressed: boolean;
  className?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${formatDate(day, "weekdayMonthDay")}, ${count} can play${isMine ? ", including you" : ""}`}
      aria-pressed={isPressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        isMine
          ? "border-transparent bg-foreground/85 text-background"
          : "border-border dark:border-input dark:bg-input/30",
        className,
      )}
    >
      <span className="text-2xl font-semibold">
        {formatDate(day, "monthDay")}
      </span>
      <span className="text-base opacity-80">
        {count} {count === 1 ? "player" : "players"}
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
