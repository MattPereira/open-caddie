import type { ReactNode } from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { formatStandingPosition } from "@/modules/seasons";
import { PlayerFace } from "./player-face";

type RankedRow = {
  playerId: string;
  name: string;
  initials: string;
  image: string | null;
  position: number;
  tied: boolean;
  isViewer: boolean;
  progress?: string | null;
  value: ReactNode;
};

export function RankedRows({
  label,
  rows,
}: {
  label: string;
  rows: RankedRow[];
}) {
  return (
    <ol aria-label={label} className="divide-y">
      {rows.map((row) => (
        <li key={row.playerId}>
          <Link
            href={`/players/${row.playerId}`}
            className={cn(
              "grid min-h-14 grid-cols-[2rem_2.5rem_1fr_auto] items-center gap-3 px-3 py-2 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
              row.isViewer &&
                "bg-primary/10 font-semibold hover:bg-primary/15 dark:bg-primary/25 dark:hover:bg-primary/30",
            )}
          >
            <span className="text-center tabular-nums">
              {formatStandingPosition(row)}
            </span>
            <PlayerFace player={row} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate leading-5">
                {row.name}
                {row.isViewer ? <span className="sr-only"> (you)</span> : null}
              </span>
              {row.progress ? (
                <span
                  className={cn(
                    "text-sm leading-5 font-normal tabular-nums",
                    !row.isViewer && "text-muted-foreground",
                  )}
                >
                  {row.progress}
                </span>
              ) : null}
            </span>
            <span className="text-right text-lg tabular-nums">{row.value}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
