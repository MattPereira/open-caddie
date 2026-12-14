import { displayName, getInitials } from "@/modules/players";
import { GreenieCard } from "@/components/domain/greenie-card";
import { WinnerCard } from "@/components/domain/winner-card";
import { TabsContent } from "@/components/ui/tabs";
import {
  greenieWinners,
  tournamentRankingByPutts,
  tournamentRankingByStrokes,
} from "@/modules/tournaments";
import type { getTournamentById } from "@/modules/tournaments/server";

import { SkinsTable } from "./skins-table";

type Tournament = NonNullable<Awaited<ReturnType<typeof getTournamentById>>>;
type TournamentRound = Tournament["rounds"][number];
type WinnerMetric = "strokes" | "putts";

type WinnerRow = {
  key: string;
  playerName: string;
  isGuest: boolean;
  initials: string;
  image: string | null;
  secondaryLabel?: string;
  secondaryValue?: string;
  primaryLabel: string;
  primaryValue: string;
};

export function WinnersTabContent({
  rounds,
  greenies,
}: {
  rounds: Tournament["rounds"];
  greenies: Tournament["greenies"];
}) {
  const strokesWinners = toWinnerRows(
    tournamentRankingByStrokes(rounds).slice(0, 3),
    "strokes",
  );
  const puttsWinners = toWinnerRows(
    tournamentRankingByPutts(rounds).slice(0, 3),
    "putts",
  );
  const greenieRows = greenieWinners(greenies);
  const hasWinners =
    strokesWinners.length > 0 ||
    puttsWinners.length > 0 ||
    greenieRows.length > 0 ||
    rounds.some((round) => round.isComplete);

  if (!hasWinners) {
    return (
      <TabsContent value="winners">
        <p className="text-sm text-muted-foreground">
          No complete rounds are eligible for winners yet.
        </p>
      </TabsContent>
    );
  }

  return (
    <TabsContent value="winners">
      <div className="flex max-w-6xl flex-col gap-6">
        <WinnersSection
          title="Strokes"
          description="Lowest net strokes"
          empty="No eligible rounds in this category yet."
          gridClassName="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
        >
          {strokesWinners.map((winner) => (
            <SimpleWinnerCard key={winner.key} winner={winner} />
          ))}
        </WinnersSection>

        <WinnersSection
          title="Putts"
          description="Fewest total putts"
          empty="No eligible rounds in this category yet."
          gridClassName="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
        >
          {puttsWinners.map((winner) => (
            <SimpleWinnerCard key={winner.key} winner={winner} />
          ))}
        </WinnersSection>

        <WinnersSection
          title="Greenies"
          description="Closest to the pin on each par 3"
          empty="No greenies recorded yet."
          gridClassName="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
        >
          {greenieRows.map((greenie) => (
            <GreenieCard
              key={`greenie-${greenie.roundId}-${greenie.hole}`}
              greenie={greenie}
            />
          ))}
        </WinnersSection>

        <SkinsTable rounds={rounds} />
      </div>
    </TabsContent>
  );
}

function WinnersSection({
  title,
  description,
  empty,
  gridClassName = "flex flex-col gap-3",
  children,
}: {
  title: string;
  description: string;
  empty: string;
  gridClassName?: string;
  children: React.ReactNode;
}) {
  const hasChildren = Array.isArray(children)
    ? children.length > 0
    : Boolean(children);

  return (
    <div className="flex flex-col gap-3">
      <SectionHeading title={title} description={description} />
      {hasChildren ? (
        <div className={gridClassName}>{children}</div>
      ) : (
        <p className="rounded-lg bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      )}
    </div>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h3 className="text-lg font-medium">{title}</h3>
      <div className="text-sm text-muted-foreground">{description}</div>
    </div>
  );
}

function SimpleWinnerCard({ winner }: { winner: WinnerRow }) {
  return (
    <WinnerCard
      playerName={winner.playerName}
      isGuest={winner.isGuest}
      initials={winner.initials}
      image={winner.image}
      secondary={
        winner.secondaryLabel != null && winner.secondaryValue != null
          ? `${winner.secondaryLabel} ${winner.secondaryValue}`
          : undefined
      }
      primaryLabel={winner.primaryLabel}
      primaryValue={winner.primaryValue}
    />
  );
}

function toWinnerRows(
  rounds: TournamentRound[],
  metric: WinnerMetric,
): WinnerRow[] {
  return rounds.map((round) => {
    const playerName = displayName({ ...round, email: null });
    const net = formatDecimalScore(round.netStrokes);
    const putts = formatWholeScore(round.totalPutts);

    return {
      key: `${metric}-${round.id}`,
      playerName,
      isGuest: round.isGuest,
      initials: getInitials({ ...round, email: null }),
      image: round.image,
      secondaryLabel: metric === "strokes" ? "Hcp" : "Net",
      secondaryValue:
        metric === "strokes" ? formatDecimalScore(round.playingHandicap) : net,
      primaryLabel: metric === "strokes" ? "Net" : "Putts",
      primaryValue: metric === "strokes" ? net : putts,
    };
  });
}

function formatWholeScore(score: number | null) {
  return score == null ? "-" : score.toString();
}

function formatDecimalScore(score: number | null) {
  return score == null ? "-" : score.toFixed(1);
}
