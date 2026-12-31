"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { answerAvailabilityRequest } from "@/app/(app)/clubs/actions";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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
type WeekdayLabel = "Sat" | "Sun";
type Step = {
  isAnswering: boolean;
  reachedBy: "opening" | "saving" | "changing" | "cancelling";
};

const cardColumns = "grid grid-cols-[3rem_5.75rem_1fr_4.25rem]";
const quickAnswerClassName =
  "aria-pressed:border-primary aria-pressed:bg-primary/10";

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
  const [picked, setPicked] = useState<string[] | null>(
    viewer.hasAnswered || viewer.canPlayDays.length > 0
      ? viewer.canPlayDays
      : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggle = (day: string) =>
    setPicked((days) =>
      days?.includes(day)
        ? days.filter((d) => d !== day)
        : [...(days ?? []), day],
    );
  const save = () => {
    if (!picked) return;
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
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="xl"
            disabled={isPending}
            aria-pressed={picked?.length === request.days.length}
            className={quickAnswerClassName}
            onClick={() => setPicked(request.days.map(({ day }) => day))}
          >
            Any of these
          </Button>
          <Button
            variant="outline"
            size="xl"
            disabled={isPending}
            aria-pressed={picked?.length === 0}
            className={quickAnswerClassName}
            onClick={() => setPicked([])}
          >
            None of these
          </Button>
        </div>
        <DayCard days={request.days} lastColumn="You">
          {(day, weekday) => {
            const isPicked = picked?.includes(day.day) ?? false;
            const count = headcount(day, {
              playerId: viewer.playerId,
              isPicked,
            });
            return (
              <button
                type="button"
                aria-label={dayLabel(day.day, count, isPicked)}
                aria-pressed={isPicked}
                disabled={isPending}
                onClick={() => toggle(day.day)}
                className={dayRowClassName(isPicked)}
              >
                <DayCells
                  day={day.day}
                  weekday={weekday}
                  count={count}
                  isMine={isPicked}
                />
                <span
                  className={cn(
                    "flex size-9 items-center justify-center justify-self-center rounded-md border-2",
                    isPicked
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-dashed border-muted-foreground/70",
                  )}
                >
                  {isPicked ? (
                    <HugeiconsIcon
                      icon={Tick02Icon}
                      strokeWidth={3}
                      className="size-6"
                    />
                  ) : null}
                </span>
              </button>
            );
          }}
        </DayCard>
      </div>
      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t bg-background px-4 py-3 sm:-mx-px sm:px-px">
        <output className="text-center text-base">
          {describePicks(picked)}
        </output>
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
            className="flex-1 text-xl"
            disabled={picked === null || isPending}
            onClick={save}
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            Save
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
  const openFirst = fullestDay(days)?.day;

  return (
    <>
      <Heading request={request} takesFocus={takesFocus}>
        Who can play in {monthsOf(days)}
      </Heading>
      {isJustSaved ? (
        <output className="flex items-center gap-2 rounded-lg bg-primary/10 px-4 py-3 font-medium">
          <HugeiconsIcon
            icon={Tick02Icon}
            strokeWidth={3}
            className="size-6 shrink-0"
          />
          Your days are saved
        </output>
      ) : null}
      <div className="flex flex-col gap-3">
        <p>Tap a day to see who can play.</p>
        <DayCard days={days} lastColumn="Names">
          {(day, weekday) => {
            const count = headcount(day);
            const isMine = day.canPlay.some(
              (p) => p.playerId === viewer?.playerId,
            );
            return (
              <Collapsible defaultOpen={day.day === openFirst}>
                <CollapsibleTrigger
                  aria-label={dayLabel(day.day, count, isMine)}
                  className={cn("group", dayRowClassName(isMine))}
                >
                  <DayCells
                    day={day.day}
                    weekday={weekday}
                    count={count}
                    isMine={isMine}
                  />
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    strokeWidth={2}
                    className="size-7 justify-self-center transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="border-t p-4">
                  <PlayerNames players={day.canPlay} />
                </CollapsibleContent>
              </Collapsible>
            );
          }}
        </DayCard>
      </div>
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
  children,
}: {
  request: AvailabilityRequestView;
  takesFocus: boolean;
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
        {answeredCount} of {askedCount} have answered
      </p>
    </div>
  );
}

function DayCard({
  days,
  lastColumn,
  children,
}: {
  days: RequestDay[];
  lastColumn: string;
  children: (day: RequestDay, weekday: WeekdayLabel) => React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg ring-1 ring-border">
      <div
        aria-hidden
        className={cn(
          cardColumns,
          "bg-muted py-2 text-base font-medium text-muted-foreground",
        )}
      >
        <span className="col-span-2 pl-3">Day</span>
        <span>Players</span>
        <span className="text-center">{lastColumn}</span>
      </div>
      {groupIntoWeekends(days).map(({ starts, saturday, sunday }) => (
        <div
          key={starts}
          className="divide-y border-t-2 border-muted-foreground/40"
        >
          {saturday ? children(saturday, "Sat") : null}
          {sunday ? children(sunday, "Sun") : null}
        </div>
      ))}
    </div>
  );
}

function DayCells({
  day,
  weekday,
  count,
  isMine,
}: {
  day: string;
  weekday: WeekdayLabel;
  count: number;
  isMine: boolean;
}) {
  return (
    <>
      <span className="flex items-center justify-center self-stretch bg-muted text-base font-medium text-muted-foreground">
        {weekday}
      </span>
      <span className="pl-3 text-xl font-semibold whitespace-nowrap tabular-nums">
        {formatDate(day, "monthDay")}
      </span>
      <span className="flex flex-col text-base leading-snug tabular-nums">
        {count} can play
        {isMine ? <span className="font-semibold">You can play</span> : null}
      </span>
    </>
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

const dayRowClassName = (isMine: boolean) =>
  cn(
    cardColumns,
    "min-h-16 w-full items-center text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset active:bg-muted",
    isMine && "bg-primary/10",
  );

const dayLabel = (day: string, count: number, isMine: boolean) =>
  `${formatDate(day, "weekdayMonthDay")}, ${count} can play${isMine ? ", including you" : ""}`;

function describePicks(picked: string[] | null) {
  if (picked === null) return "Tap a day, or tap None of these";
  if (picked.length === 0) return "You can't play any of these days";
  return `You can play ${picked.length} ${picked.length === 1 ? "day" : "days"}`;
}
