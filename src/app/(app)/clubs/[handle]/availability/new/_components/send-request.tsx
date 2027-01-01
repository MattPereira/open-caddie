"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
  emailPlayersNotYetEmailed,
  sendAvailabilityRequest,
} from "@/app/(app)/clubs/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { formatDate } from "@/lib/dates";
import type { getAvailabilitySendPlan } from "@/modules/availability/server";
import { BottomBar, Weekends } from "../../_components/day-grid";
import { AddDay } from "./add-day";

type SendPlan = NonNullable<
  Awaited<ReturnType<typeof getAvailabilitySendPlan>>
>;
type Refused = {
  ok: false;
  error: string;
  savedRequest?: { id: number; path: string };
};

export function SendRequest({
  club,
  plan,
  today,
}: {
  club: { id: number; name: string; path: string };
  plan: SendPlan;
  today: string;
}) {
  const [days, setDays] = useState(plan.days);
  const [savedRequest, setSavedRequest] = useState<Refused["savedRequest"]>();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (send: () => Promise<Refused>) => {
    setError(null);
    startTransition(async () => {
      try {
        const refused = await send();
        setError(refused.error);
        setSavedRequest((before) => refused.savedRequest ?? before);
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError(
          "Something went wrong. Some Players may have been emailed already, so look at the Club's Availability page before you send again.",
        );
      }
    });
  };

  if (savedRequest)
    return (
      <>
        <h1 className="text-2xl font-semibold">Ask for Availability</h1>
        {error ? (
          <Alert variant="error">
            <AlertTitle className="text-lg">
              We couldn&apos;t finish sending
            </AlertTitle>
            <AlertDescription className="text-base">{error}</AlertDescription>
          </Alert>
        ) : null}
        <p>
          Your request is saved. Try again emails only the Players who
          haven&apos;t been emailed yet.
        </p>
        <BottomBar>
          <Button
            size="2xl"
            disabled={isPending}
            onClick={() =>
              run(() => emailPlayersNotYetEmailed(savedRequest.id))
            }
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            Try again
          </Button>
          <Button asChild size="2xl" variant="ghost">
            <Link href={savedRequest.path}>See the request</Link>
          </Button>
        </BottomBar>
      </>
    );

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
      <Recipients plan={plan} />
      <BottomBar>
        <div className="flex gap-2">
          <Button asChild size="2xl" variant="ghost">
            <Link href={club.path}>Cancel</Link>
          </Button>
          <Button
            size="2xl"
            className="flex-1"
            disabled={isPending}
            onClick={() =>
              run(() => sendAvailabilityRequest({ clubId: club.id, days }))
            }
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            Send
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

function Recipients({
  plan: { emailedCount, optedOutCount, noEmailCount },
}: {
  plan: SendPlan;
}) {
  const reasons = [
    optedOutCount > 0 ? `${optedOutCount} opted out` : null,
    noEmailCount > 0
      ? `${noEmailCount} ${noEmailCount === 1 ? "has" : "have"} no email`
      : null,
  ].filter((reason) => reason !== null);

  return (
    <div>
      <p className="font-medium">
        {emailedCount} {emailedCount === 1 ? "Player" : "Players"} will be
        emailed.
      </p>
      {reasons.length > 0 ? (
        <p className="text-base text-muted-foreground">
          {optedOutCount + noEmailCount} won&apos;t be: {reasons.join(", ")}.
        </p>
      ) : null}
    </div>
  );
}
