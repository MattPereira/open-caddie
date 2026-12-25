import Link from "next/link";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { HomeStandings } from "../_lib/home-standings";
import { rowsAroundViewer, standingSummary } from "../_lib/home-text";
import { HomeRows, HomeSection } from "./home-section";

export function StandingsSection({ standings }: { standings: HomeStandings }) {
  return (
    <HomeSection
      title={standings.clubName}
      description={standingSummary(standings.rows)}
      href={standings.href}
    >
      <HomeRows>
        {rowsAroundViewer(standings.rows).map((row) => (
          <Link
            key={row.playerId}
            href={`/players/${row.playerId}`}
            className={cn(
              "grid min-h-14 grid-cols-[2rem_2.5rem_1fr_auto] items-center gap-3 px-3 py-2 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
              row.isViewer &&
                "bg-primary/10 font-semibold hover:bg-primary/15 dark:bg-primary/25 dark:hover:bg-primary/30",
            )}
          >
            <span className="text-center tabular-nums">
              {row.positionLabel}
            </span>
            <Avatar className="size-10">
              {row.image ? <AvatarImage src={row.image} alt="" /> : null}
              <AvatarFallback>{row.initials}</AvatarFallback>
            </Avatar>
            <span className="truncate">
              {row.name}
              {row.isViewer ? " (you)" : ""}
            </span>
            <span className="text-lg tabular-nums">
              {row.points}
              <span className="sr-only"> points</span>
            </span>
          </Link>
        ))}
      </HomeRows>
    </HomeSection>
  );
}
