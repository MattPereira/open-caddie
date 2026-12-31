"use client";

import { useId, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { setAvailabilityEmailOptOut } from "@/app/(app)/clubs/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type { AskedPlayer } from "@/modules/availability/server";

export function AskedPlayersPanel({
  id,
  clubId,
  requestPath,
  players,
}: {
  id: string;
  clubId: number;
  requestPath: string;
  players: AskedPlayer[];
}) {
  const unanswered = players.filter((player) => !player.hasAnswered).length;

  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-4 rounded-xl border p-4"
    >
      <h2 id={`${id}-heading`} className="text-xl font-semibold">
        {unanswered} {unanswered === 1 ? "hasn't" : "haven't"} answered
      </h2>
      <ul className="mt-2 -mb-4 divide-y">
        {players.map((player) => (
          <AskedPlayerRow
            key={player.playerId}
            clubId={clubId}
            player={player}
            answerPath={`${requestPath}/players/${player.playerId}`}
          />
        ))}
      </ul>
    </section>
  );
}

function AskedPlayerRow({
  clubId,
  player,
  answerPath,
}: {
  clubId: number;
  player: AskedPlayer;
  answerPath: string;
}) {
  const { playerId, name } = player;
  const nameId = useId();
  const labelId = useId();
  const switchId = useId();
  const [hasOptedOut, showOptedOut] = useOptimistic(player.hasOptedOut);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const choose = (chosen: boolean) => {
    setError(null);
    startTransition(async () => {
      showOptedOut(chosen);
      try {
        const result = await setAvailabilityEmailOptOut({
          clubId,
          playerId,
          hasOptedOut: chosen,
        });
        if (!result.ok) setError(result.error);
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError("We couldn't save that. Please try again.");
      }
    });
  };

  return (
    <li className="flex flex-col gap-2 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 leading-snug">
          <p id={nameId} className="font-medium">
            {name}
          </p>
          <p className="text-base text-muted-foreground">{statusOf(player)}</p>
        </div>
        <Button asChild variant="outline" size="xl">
          <Link href={answerPath} aria-label={`Answer for them: ${name}`}>
            Answer for them
          </Link>
        </Button>
      </div>
      <Field orientation="horizontal">
        <FieldLabel
          id={labelId}
          htmlFor={switchId}
          className="py-2 text-base font-normal"
        >
          Don&apos;t email about Availability
        </FieldLabel>
        <Switch
          id={switchId}
          aria-labelledby={`${labelId} ${nameId}`}
          checked={hasOptedOut}
          onCheckedChange={choose}
        />
      </Field>
      <FieldError
        className="text-base"
        errors={error ? [{ message: error }] : []}
      />
    </li>
  );
}

function statusOf({ hasAnswered, isEmailed }: AskedPlayer): string {
  if (hasAnswered) return "Answered";
  return isEmailed ? "Hasn't answered" : "Hasn't answered, not\u00a0emailed";
}
