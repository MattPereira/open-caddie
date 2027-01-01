"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { createAvailabilityRequest } from "@/app/(app)/clubs/actions";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { formatDate } from "@/lib/dates";
import { BottomBar, Weekends } from "../../_components/day-grid";
import { AddDay } from "./add-day";

export function NewRequest({
  club,
  prefilledDays,
  today,
}: {
  club: { id: number; path: string };
  prefilledDays: string[];
  today: string;
}) {
  const [days, setDays] = useState(prefilledDays);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const create = () => {
    setError(null);
    startTransition(async () => {
      try {
        const refused = await createAvailabilityRequest({
          clubId: club.id,
          days,
        });
        setError(refused.error);
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError(
          "Something went wrong. Your request may have been created already, so look at the Club's Availability page before you try again.",
        );
      }
    });
  };

  return (
    <>
      <h1 className="text-2xl font-semibold">New Availability Request</h1>
      {days.length > 0 ? (
        <Weekends days={days.map((day) => ({ day }))}>
          {({ day }) => (
            <DayToAsk
              day={day}
              disabled={isPending}
              onRemove={() => setDays(days.filter((other) => other !== day))}
            />
          )}
        </Weekends>
      ) : (
        <p>Pick at least one day.</p>
      )}
      <AddDay
        days={days}
        today={today}
        disabled={isPending}
        onAdd={(day) => setDays([...days, day].toSorted())}
      />
      <BottomBar>
        <div className="grid grid-cols-2 gap-2">
          <Button asChild size="2xl" variant="secondary">
            <Link href={club.path}>Cancel</Link>
          </Button>
          <Button
            size="2xl"
            disabled={isPending || days.length === 0}
            onClick={create}
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            Create
          </Button>
        </div>
        <FieldError
          className="text-base"
          errors={error ? [{ message: error }] : []}
        />
      </BottomBar>
    </>
  );
}

function DayToAsk({
  day,
  disabled,
  onRemove,
}: {
  day: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border bg-card py-1 pr-1 pl-4">
      <span className="text-xl font-semibold tabular-nums">
        {formatDate(day, "monthDay")}
      </span>
      <Button
        variant="ghost"
        size="icon-xl"
        aria-label={`Remove ${formatDate(day, "weekdayMonthDay")}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <HugeiconsIcon icon={Cancel01Icon} aria-hidden />
      </Button>
    </div>
  );
}
