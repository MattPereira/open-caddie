"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { headcount } from "@/modules/availability";
import {
  BottomBar,
  DayTile,
  LeaveButton,
  Weekends,
  type RequestDay,
} from "../../_components/day-grid";

export function AnswerDays({
  days,
  player,
  wording,
  leave,
  canCancel = false,
  saveAnswer,
  onSaved,
  children,
}: {
  days: RequestDay[];
  player: { playerId: string; hasAnswered: boolean; canPlayDays: string[] };
  wording: {
    title: string;
    hint: string;
    noneOfThese: string;
    playerLabel: string;
  };
  leave: { href: string; label: string };
  canCancel?: boolean;
  saveAnswer: (
    canPlayDays: string[],
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSaved?: () => void;
  children?: React.ReactNode;
}) {
  const [picked, setPicked] = useState(player.canPlayDays);
  const [isJustSaved, setIsJustSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isSaved = player.hasAnswered && hasSameDays(picked, player.canPlayDays);

  const pick = (change: (before: string[]) => string[]) => {
    setIsJustSaved(false);
    setPicked(change);
  };
  const toggle = (day: string) =>
    pick((before) =>
      before.includes(day) ? before.filter((d) => d !== day) : [...before, day],
    );
  const toggleAll = (column: string[]) =>
    pick((before) => {
      const others = before.filter((d) => !column.includes(d));
      return column.every((d) => before.includes(d))
        ? others
        : [...others, ...column];
    });
  const save = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveAnswer(picked);
        startTransition(() => {
          if (!result.ok) return setError(result.error);
          setIsJustSaved(true);
          onSaved?.();
        });
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError("We couldn't save these days. Please try again.");
      }
    });
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{wording.title}</h1>
        {player.hasAnswered ? null : <p>{wording.hint}</p>}
      </div>
      <Weekends
        days={days}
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
              count={headcount(day, { playerId: player.playerId, isPicked })}
              isPicked={isPicked}
              playerLabel={wording.playerLabel}
              disabled={isPending}
              onClick={() => toggle(day.day)}
            />
          );
        }}
      </Weekends>
      {children}
      <BottomBar>
        {isSaved ? (
          <LeaveButton {...leave} takesFocus={isJustSaved} />
        ) : (
          <div className="flex gap-2">
            {canCancel ? (
              <Button asChild size="2xl" variant="ghost">
                <Link href={leave.href}>Cancel</Link>
              </Button>
            ) : null}
            <Button
              size="2xl"
              variant={picked.length === 0 ? "outline" : "default"}
              className="flex-1 whitespace-normal"
              disabled={isPending}
              onClick={save}
            >
              {isPending ? <Spinner data-icon="inline-start" /> : null}
              {picked.length === 0 ? wording.noneOfThese : "Save"}
            </Button>
          </div>
        )}
        <FieldError
          className="text-base"
          errors={error && !isSaved ? [{ message: error }] : []}
        />
      </BottomBar>
    </>
  );
}

function hasSameDays(a: string[], b: string[]) {
  return a.length === b.length && a.every((day) => b.includes(day));
}
