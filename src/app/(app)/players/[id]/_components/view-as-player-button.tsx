"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { ViewIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { viewAsPlayer } from "../../actions";

export function ViewAsPlayerButton({ playerId }: { playerId: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function start() {
    setError("");
    startTransition(async () => {
      try {
        const result = await viewAsPlayer(playerId);
        setError(result.error);
      } catch (thrown) {
        unstable_rethrow(thrown);
        setError("We couldn't open the app as this Player. Please try again.");
      }
    });
  }

  return (
    <div className="flex w-full flex-col gap-1 sm:w-auto">
      <Button
        variant="secondary"
        size="xl"
        className="w-full sm:w-auto"
        disabled={isPending}
        onClick={start}
      >
        <HugeiconsIcon icon={ViewIcon} data-icon="inline-start" />
        View as this Player
      </Button>
      <FieldError errors={error ? [{ message: error }] : []} />
    </div>
  );
}
