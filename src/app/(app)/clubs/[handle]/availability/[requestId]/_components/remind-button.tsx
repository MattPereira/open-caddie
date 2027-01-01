"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

import { remindUnansweredPlayers } from "@/app/(app)/clubs/actions";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { playersText } from "../../_components/day-grid";

export function RemindButton({
  requestId,
  hasUnanswered,
}: {
  requestId: number;
  hasUnanswered: boolean;
}) {
  const [emailedCount, setEmailedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  if (!hasUnanswered) return null;

  const remind = () => {
    setError(null);
    setEmailedCount(null);
    startTransition(async () => {
      try {
        const result = await remindUnansweredPlayers(requestId);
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
      <Button
        variant="outline"
        size="xl"
        className="h-auto min-h-12 py-2 whitespace-normal"
        disabled={isPending}
        onClick={remind}
      >
        {isPending ? <Spinner data-icon="inline-start" /> : null}
        Remind those who haven&apos;t answered
      </Button>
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
