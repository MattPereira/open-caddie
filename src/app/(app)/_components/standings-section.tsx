import Image from "next/image";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";

import { HeroFrame } from "@/components/features/courses/hero-frame";
import { appPageIcons } from "@/components/layout/app-nav-items";
import { Button } from "@/components/ui/button";
import type { HomeStandings } from "../_lib/home-standings";
import { HomeCard } from "./home-card";
import { HomeSection } from "./home-section";
import { RankedRows } from "./ranked-rows";

export function StandingsSection({ tables }: { tables: HomeStandings[] }) {
  return (
    <HomeSection title="Standings">
      <div className="flex flex-col gap-6">
        {tables.map((standings) => (
          <StandingsCard key={standings.href} standings={standings} />
        ))}
      </div>
    </HomeSection>
  );
}

function StandingsCard({ standings }: { standings: HomeStandings }) {
  const label = `Season ${standings.season} Standings, ${standings.clubName}`;
  return (
    <HomeCard
      href={standings.href}
      hero={<StandingsHero standings={standings} />}
      action={
        <Button asChild size="2xl" variant="secondary">
          <Link href={standings.href} aria-label={`See Standings, ${label}`}>
            See Standings
          </Link>
        </Button>
      }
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
  );
}

function StandingsHero({
  standings: { clubName, clubLogo, season },
}: {
  standings: HomeStandings;
}) {
  return (
    <HeroFrame className="rounded-none" media={null}>
      {clubLogo ? (
        <div className="absolute inset-y-4 right-4 aspect-square sm:inset-y-6 sm:right-6">
          <Image
            src={clubLogo}
            alt=""
            fill
            sizes="288px"
            className="object-contain"
          />
        </div>
      ) : (
        <div className="absolute inset-y-0 right-0 flex aspect-square items-center justify-center text-white/50">
          <HugeiconsIcon icon={appPageIcons.clubs} size={48} aria-hidden />
        </div>
      )}
      <p className="absolute top-0 left-0 p-4 text-sm font-medium text-white text-shadow-lg sm:p-5 sm:text-base">
        {clubName}
      </p>
      <p className="absolute bottom-0 left-0 p-4 text-xl font-medium text-white text-shadow-lg sm:p-5 sm:text-4xl">
        Season {season}
      </p>
    </HeroFrame>
  );
}
