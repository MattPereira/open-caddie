"use client";

import { useState, useTransition } from "react";
import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { joinTournament } from "../actions";

export function JoinTournamentButton({
  tournamentId,
  size,
  className,
}: {
  tournamentId: number;
  size: "xl" | "2xl";
  className?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const join = () => {
    setError(null);
    startTransition(async () => {
      const result = await joinTournament(tournamentId);
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Button
        size={size}
        className="w-full"
        disabled={isPending}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `join-error-${tournamentId}` : undefined}
        onClick={join}
      >
        {isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" />
        )}
        Join Tournament
      </Button>
      {error ? (
        <p
          id={`join-error-${tournamentId}`}
          role="alert"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
