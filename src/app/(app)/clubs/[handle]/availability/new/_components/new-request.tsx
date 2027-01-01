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
  club: { id: number; name: string; path: string };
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
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Ask for Availability</h1>
        <p>Which days should {club.name} be asked about?</p>
      </div>
      <Weekends days={days.map((day) => ({ day }))}>
        {({ day }) => (
          <DayToAsk
            day={day}
            disabled={isPending}
            onRemove={() => setDays(days.filter((other) => other !== day))}
          />
        )}
      </Weekends>
      <AddDay
        days={days}
        today={today}
        disabled={isPending}
        onAdd={(day) => setDays([...days, day].toSorted())}
      />
      <p>
        {club.name} sees this on Home as soon as you create it. Nobody is
        emailed until you choose to.
      </p>
      <BottomBar>
        <div className="flex gap-2">
          <Button asChild size="2xl" variant="ghost">
            <Link href={club.path}>Cancel</Link>
          </Button>
          <Button
            size="2xl"
            className="flex-1"
            disabled={isPending}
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
