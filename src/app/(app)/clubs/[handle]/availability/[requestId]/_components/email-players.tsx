"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

import {
  emailPlayersNotYetEmailed,
  remindUnansweredPlayers,
} from "@/app/(app)/clubs/actions";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { EmailPlan } from "@/modules/availability";
import type { SendResult } from "@/modules/availability/server";
import { playersText } from "../../_components/day-grid";

export function EmailPlayers({
  requestId,
  plan,
}: {
  requestId: number;
  plan: EmailPlan;
}) {
  const [emailedCount, setEmailedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isFirstEmailDue = plan.toEmailCount > 0;
  const skipped = skippedText(plan);

  const run = (email: (requestId: number) => Promise<SendResult>) => {
    setError(null);
    setEmailedCount(null);
    startTransition(async () => {
      try {
        const result = await email(requestId);
        startTransition(() => {
          if (result.ok) setEmailedCount(result.emailedCount);
          else setError(result.error);
        });
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError(
          "Something went wrong. Some Players may have been emailed already.",
        );
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {plan.hasEmailedAnyone ? null : (
        <p className="font-medium">Nobody&apos;s been emailed yet.</p>
      )}
      {isFirstEmailDue ? (
        <Button
          size="xl"
          disabled={isPending}
          onClick={() => run(emailPlayersNotYetEmailed)}
        >
          {isPending ? <Spinner data-icon="inline-start" /> : null}
          Email {plan.toEmailCount}{" "}
          {plan.toEmailCount === 1 ? "Player" : "Players"}
        </Button>
      ) : null}
      {plan.hasEmailedAnyone && !isFirstEmailDue ? (
        <Button
          variant="outline"
          size="xl"
          className="h-auto min-h-12 py-2 whitespace-normal"
          disabled={isPending}
          onClick={() => run(remindUnansweredPlayers)}
        >
          {isPending ? <Spinner data-icon="inline-start" /> : null}
          Remind those who haven&apos;t answered
        </Button>
      ) : null}
      {skipped && (isFirstEmailDue || !plan.hasEmailedAnyone) ? (
        <p className="text-base text-muted-foreground">{skipped}</p>
      ) : null}
      <output className="text-base text-muted-foreground empty:hidden">
        {emailedCount === null ? null : `Emailed ${playersText(emailedCount)}.`}
      </output>
      <FieldError
        className="text-base"
        errors={error ? [{ message: error }] : []}
      />
    </div>
  );
}

function skippedText({ optedOutCount, noEmailCount }: EmailPlan) {
  const reasons = [
    optedOutCount > 0 ? `${optedOutCount} opted out` : null,
    noEmailCount > 0
      ? `${noEmailCount} ${noEmailCount === 1 ? "has" : "have"} no email`
      : null,
  ].filter((reason) => reason !== null);
  if (reasons.length === 0) return null;
  return `${optedOutCount + noEmailCount} won't be: ${reasons.join(", ")}.`;
}
