"use client";

import { Fragment, useState, useTransition } from "react";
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

export function AvailabilityGrid({
  clubName,
  request,
}: {
  clubName: string;
  request: AvailabilityRequestView;
}) {
  const { viewer } = request;
  const [isAnswering, setIsAnswering] = useState(viewer?.hasAnswered === false);

  return viewer && isAnswering ? (
    <AnswerDays
      request={request}
      viewer={viewer}
      onSaved={() => setIsAnswering(false)}
    />
  ) : (
    <WhoCanPlay
      clubName={clubName}
      request={request}
      onChangeDays={() => setIsAnswering(true)}
    />
  );
}

function AnswerDays({
  request,
  viewer,
  onSaved,
}: {
  request: AvailabilityRequestView;
  viewer: Viewer;
  onSaved: () => void;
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
      <Heading request={request}>Tap the days you can play</Heading>
      <Weekends days={request.days}>
        {(day) => {
          const isPicked = picked?.includes(day.day) ?? false;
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
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="xl"
          disabled={isPending}
          onClick={() => setPicked(request.days.map(({ day }) => day))}
        >
          Any of these
        </Button>
        <Button
          variant="outline"
          size="xl"
          disabled={isPending}
          aria-pressed={picked?.length === 0}
          className="aria-pressed:border-primary aria-pressed:bg-primary/10"
          onClick={() => setPicked([])}
        >
          None of these
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <Button
          size="2xl"
          className="text-xl"
          disabled={picked === null || isPending}
          onClick={save}
        >
          {isPending ? <Spinner data-icon="inline-start" /> : null}
          Save
        </Button>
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
  onChangeDays,
}: {
  clubName: string;
  request: AvailabilityRequestView;
  onChangeDays: () => void;
}) {
  const { days, viewer } = request;
  const [tappedDay, setTappedDay] = useState<string | null>(null);
  const open = days.find(({ day }) => day === tappedDay) ?? fullestDay(days);

  return (
    <>
      <Heading request={request}>Who can play in {monthsOf(days)}</Heading>
      <Weekends days={days}>
        {(day) => (
          <DayTile
            day={day.day}
            count={headcount(day)}
            isMine={day.canPlay.some((p) => p.playerId === viewer?.playerId)}
            isPressed={day === open}
            className="aria-pressed:ring-3 aria-pressed:ring-ring"
            onClick={() => setTappedDay(day.day)}
          />
        )}
      </Weekends>
      {open ? (
        <section
          aria-live="polite"
          className="flex flex-col gap-2 rounded-xl border p-4"
        >
          <h2 className="text-xl font-semibold">
            {formatDate(open.day, "weekdayMonthDay")}: {headcount(open)} can
            play
          </h2>
          <p>{open.canPlay.map(nameAndEnterer).join(", ") || "Nobody yet"}</p>
        </section>
      ) : null}
      {viewer ? (
        <Button variant="outline" size="xl" onClick={onChangeDays}>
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
  children,
}: {
  request: AvailabilityRequestView;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold">{children}</h1>
      <p>
        {answeredCount} of {askedCount} have answered
      </p>
    </div>
  );
}

function Weekends({
  days,
  children,
}: {
  days: RequestDay[];
  children: (day: RequestDay) => React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <b className="text-center">Saturday</b>
      <b className="text-center">Sunday</b>
      {groupIntoWeekends(days).map(({ starts, saturday, sunday }) => (
        <Fragment key={starts}>
          {saturday ? children(saturday) : <span />}
          {sunday ? children(sunday) : <span />}
        </Fragment>
      ))}
    </div>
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
        "flex min-h-28 flex-col items-center justify-center rounded-xl border-2 p-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        isMine && "border-primary bg-primary/10",
        className,
      )}
    >
      <span className="text-2xl font-semibold">
        {formatDate(day, "monthDay")}
      </span>
      <span className="text-base tabular-nums">{count} can play</span>
      <span className="min-h-6 text-base font-semibold">
        {isMine ? "✓ You can play" : null}
      </span>
    </button>
  );
}

function nameAndEnterer({ name, enteredBy }: RequestDay["canPlay"][number]) {
  return enteredBy ? `${name} (entered by ${enteredBy})` : name;
}
