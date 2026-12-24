"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { ViewIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { stopViewing } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";

export function ViewingAsPlayerBanner({
  playerId,
  name,
}: {
  playerId: string;
  name: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);

  function stop() {
    setHasFailed(false);
    startTransition(async () => {
      try {
        await stopViewing(playerId);
      } catch (thrown) {
        unstable_rethrow(thrown);
        setHasFailed(true);
      }
    });
  }

  return (
    <aside
      aria-label="Viewing as a Player"
      className="sticky top-0 z-20 flex items-center gap-3 border-b border-warning-foreground/20 bg-warning px-3 py-2 text-warning-foreground"
    >
      <HugeiconsIcon icon={ViewIcon} className="size-5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-base">
          Viewing as <span className="font-medium">{name}</span>
        </p>
        {hasFailed ? (
          <p role="alert" className="text-sm">
            We couldn&apos;t stop. Please try again.
          </p>
        ) : null}
      </div>
      <Button variant="outline" size="lg" disabled={isPending} onClick={stop}>
        Stop
      </Button>
    </aside>
  );
}
