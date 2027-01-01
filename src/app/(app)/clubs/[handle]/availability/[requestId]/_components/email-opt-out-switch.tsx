"use client";

import { useId, useOptimistic, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

import { setAvailabilityEmailOptOut } from "@/app/(app)/clubs/actions";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";

export function EmailOptOutSwitch({
  clubId,
  player,
}: {
  clubId: number;
  player: { playerId: string; hasOptedOut: boolean };
}) {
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
          playerId: player.playerId,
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
    <div className="flex flex-col gap-2 rounded-xl border bg-card px-4 py-2">
      <Field orientation="horizontal">
        <FieldLabel htmlFor={switchId} className="py-2 text-lg font-normal">
          Don&apos;t email about Availability
        </FieldLabel>
        <Switch id={switchId} checked={hasOptedOut} onCheckedChange={choose} />
      </Field>
      <FieldError
        className="text-base"
        errors={error ? [{ message: error }] : []}
      />
    </div>
  );
}
