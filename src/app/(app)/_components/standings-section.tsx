import type { HomeStandings } from "../_lib/home-standings";
import { ClubLogo } from "./club-logo";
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
        hero={<StandingsTableHead standings={standings} />}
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

function StandingsTableHead({
  standings: { clubName, clubLogo, season },
}: {
  standings: HomeStandings;
}) {
  return (
    <div className="grid grid-cols-[5.25rem_1fr_auto] items-center gap-3 bg-muted/50 p-3">
      <ClubLogo logo={clubLogo} />
      <div className="min-w-0">
        <p className="text-xl font-medium">Season {season}</p>
        <p className="truncate text-sm text-muted-foreground">{clubName}</p>
      </div>
      <p aria-hidden className="self-end text-sm text-muted-foreground">
        Points
      </p>
    </div>
  );
}
