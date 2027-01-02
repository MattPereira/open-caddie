import type { HomeStandings } from "../_lib/home-standings";
import { HomeCard } from "./home-card";
import { HomeCardHead } from "./home-card-head";
import { HomeSection } from "./home-section";
import { RankedRows } from "./ranked-rows";
import { SeeButton } from "./see-button";

export function StandingsSection({ standings }: { standings: HomeStandings }) {
  const label = `Season ${standings.season} Standings, ${standings.clubName}`;
  return (
    <HomeSection title="Standings">
      <HomeCard
        href={standings.href}
        hero={
          <HomeCardHead
            logo={standings.clubLogo}
            title={standings.clubName}
            aside={
              <p aria-hidden className="self-end text-sm text-muted-foreground">
                Points
              </p>
            }
          >
            <p>Season {standings.season}</p>
          </HomeCardHead>
        }
        action={
          <SeeButton
            href={standings.href}
            text="See Standings"
            label={`See Standings, ${label}`}
          />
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
    </HomeSection>
  );
}
