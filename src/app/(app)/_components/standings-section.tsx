import Image from "next/image";
import { HugeiconsIcon } from "@hugeicons/react";

import { appPageIcons } from "@/components/layout/app-nav-items";
import type { HomeStandings } from "../_lib/home-standings";
import { HomeCard } from "./home-card";
import { HomeSection } from "./home-section";
import { RankedRows } from "./ranked-rows";

export function StandingsSection({ standings }: { standings: HomeStandings }) {
  const label = `Season ${standings.season} Standings, ${standings.clubName}`;
  return (
    <HomeSection
      title="Standings"
      link={{
        href: standings.href,
        text: "See Standings",
        label: `See Standings, ${label}`,
      }}
    >
      <HomeCard
        href={standings.href}
        hero={<StandingsSummary standings={standings} />}
      >
        <RankedRows
          label={label}
          rows={standings.rows.map((row) => ({
            ...row,
            value: (
              <>
                {row.points}
                <span className="sr-only"> points</span>
              </>
            ),
          }))}
        />
      </HomeCard>
    </HomeSection>
  );
}

function StandingsSummary({
  standings: { clubName, clubLogo, season },
}: {
  standings: HomeStandings;
}) {
  return (
    <div className="flex justify-between gap-4 p-4 sm:p-5">
      <div className="flex min-w-0 flex-col justify-between">
        <p className="truncate text-sm font-medium sm:text-base">{clubName}</p>
        <p className="text-xl font-medium sm:text-4xl">Season {season}</p>
      </div>
      {clubLogo ? (
        <Image
          src={clubLogo}
          alt=""
          width={112}
          height={112}
          className="size-20 shrink-0 object-contain sm:size-28"
        />
      ) : (
        <div className="flex size-20 shrink-0 items-center justify-center text-muted-foreground sm:size-28">
          <HugeiconsIcon icon={appPageIcons.clubs} size={48} aria-hidden />
        </div>
      )}
    </div>
  );
}
