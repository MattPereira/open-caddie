import { displayName, getInitials } from "@/modules/players";
import type { ReactNode } from "react";
import { TableFrame } from "@/components/shared/responsive-table";
import type { NetScoringRound } from "@/modules/rounds/server";
import { WinnerCard } from "@/components/domain/winner-card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { MatchPlayStatus, ScoredContest } from "@/modules/matches";
import { cn } from "@/lib/utils";
import { required } from "@/lib/required";

export type MatchPlaySideView = {
  id: string;
  name: string;
  label: string;
  initials: string;
  image: string | null;
  rounds: NetScoringRound[];
  receivedStrokes: number;
  holesWon: number;
};

export type StoredMatchPlayTeam = {
  id: number;
  name: string;
  rounds: NetScoringRound[];
};

type MatchPlayHoleView = ScoredContest["holes"][number];
export type MatchPlayView = Omit<ScoredContest, "sides"> & {
  sides: MatchPlaySideView[];
};

export type SideTone = "winning" | "losing" | "neutral";

export type MatchPlaySideCardProps = {
  side: MatchPlaySideView;
  label: string;
  secondary: ReactNode;
  primaryValue: string;
  primaryLabel?: string;
  tone: SideTone;
};

export function MatchPlayRules({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-3xl">
      <Accordion type="single" collapsible className="rounded-lg border px-4">
        <AccordionItem value="rules">
          <AccordionTrigger className="text-base">
            How match play works
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            {children}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

export function MatchPlayCardRow({
  matchPlay,
  renderSideCard,
}: {
  matchPlay: MatchPlayView;
  renderSideCard?: (props: MatchPlaySideCardProps) => ReactNode;
}) {
  const sideCards = matchPlay.sides.map((side, sideIndex) => {
    const primaryValue = formatSideMatchStatus(side, matchPlay.finalStatus);
    const primaryLabel = formatMatchStatusSubtext({
      side,
      matchPlay,
    });
    const secondary = formatSideSecondary(side);
    const tone = getSideTone(side, matchPlay.finalStatus);

    if (renderSideCard) {
      return renderSideCard({
        side,
        label: `Side ${String.fromCharCode(65 + sideIndex)}`,
        secondary,
        primaryValue,
        primaryLabel,
        tone,
      });
    }

    return (
      <WinnerCard
        key={side.id}
        playerName={side.name}
        initials={side.initials}
        image={side.image}
        secondary={secondary}
        primaryValue={primaryValue}
        primaryLabel={primaryLabel}
        primaryValueTone={tone}
      />
    );
  });

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="grid w-full grid-cols-1 items-center gap-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-3">
        {sideCards[0]}
        <div className="flex items-center justify-center text-sm font-semibold text-muted-foreground">
          VS
        </div>
        {sideCards[1]}
      </div>
    </div>
  );
}

export function MatchPlaySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3">
      <h3 className="text-lg font-medium">{title}</h3>
      {children}
    </section>
  );
}

export function MatchPlayTable({
  holes,
  sides,
}: {
  holes: MatchPlayHoleView[];
  sides: MatchPlaySideView[];
}) {
  const frontNine = holes.slice(0, 9);
  const backNine = holes.slice(9);

  return (
    <>
      <div className="hidden lg:block">
        <MatchPlayFullTable holes={holes} sides={sides} />
      </div>
      <div className="lg:hidden">
        <Tabs defaultValue="front" className="w-full gap-5 sm:w-fit">
          <TabsList className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-11 sm:w-72">
            <TabsTrigger value="front" className="px-4 text-base">
              Front
            </TabsTrigger>
            <TabsTrigger value="back" className="px-4 text-base">
              Back
            </TabsTrigger>
          </TabsList>
          <TabsContent value="front">
            <MatchPlayNineTable label="Out" holes={frontNine} sides={sides} />
          </TabsContent>
          <TabsContent value="back">
            <MatchPlayNineTable label="In" holes={backNine} sides={sides} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

function MatchPlayFullTable({
  holes,
  sides,
}: {
  holes: MatchPlayHoleView[];
  sides: MatchPlaySideView[];
}) {
  const frontNine = holes.slice(0, 9);
  const backNine = holes.slice(9);
  const allRounds = sides.flatMap((side) => side.rounds);

  const outTotals = new Map<number, number>();
  const inTotals = new Map<number, number>();
  allRounds.forEach((round) => {
    outTotals.set(
      round.id,
      frontNine.reduce((count, hole) => {
        const s = hole.playerScores.find((p) => p.roundId === round.id);
        return count + (s?.wonHole ? 1 : 0);
      }, 0),
    );
    inTotals.set(
      round.id,
      backNine.reduce((count, hole) => {
        const s = hole.playerScores.find((p) => p.roundId === round.id);
        return count + (s?.wonHole ? 1 : 0);
      }, 0),
    );
  });

  return (
    <TableFrame className="w-full">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="sticky left-0 z-10 bg-muted/60 px-2">
              Player
            </TableHead>
            {frontNine.map((hole) => (
              <TableHead key={hole.hole} className="px-1 text-center">
                {hole.hole}
              </TableHead>
            ))}
            <TableHead className="w-12 border-x bg-muted/60 px-1 text-center">
              Out
            </TableHead>
            {backNine.map((hole) => (
              <TableHead key={hole.hole} className="px-1 text-center">
                {hole.hole}
              </TableHead>
            ))}
            <TableHead className="w-12 border-x bg-muted/60 px-1 text-center">
              In
            </TableHead>
            <TableHead className="w-12 border-x bg-muted/60 px-1 text-center">
              Tot
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sides.flatMap((side, sideIndex) => {
            const sideOut = side.rounds.reduce(
              (sum, round) => sum + (outTotals.get(round.id) ?? 0),
              0,
            );
            const sideIn = side.rounds.reduce(
              (sum, round) => sum + (inTotals.get(round.id) ?? 0),
              0,
            );
            const sideTotal = sideOut + sideIn;
            const isSideDivider = sideIndex < sides.length - 1;
            return side.rounds.map((round, roundIndex) => (
              <TableRow
                key={round.id}
                className={cn(
                  isSideDivider &&
                    roundIndex === side.rounds.length - 1 &&
                    "[&>td]:border-b [&>td]:border-b-foreground/20",
                )}
              >
                <TableCell className="sticky left-0 z-10 bg-card font-medium">
                  {formatRoundLabel(round)}
                </TableCell>
                {frontNine.map((hole) => {
                  const result = hole.playerScores.find(
                    (s) => s.roundId === round.id,
                  );
                  return (
                    <TableCell
                      key={hole.hole}
                      className="px-1 py-2 text-center tabular-nums"
                    >
                      <NetScore
                        score={result?.netScore ?? null}
                        adjusted={(result?.receivedStrokes ?? 0) > 0}
                        wonHole={result?.wonHole ?? false}
                      />
                    </TableCell>
                  );
                })}
                {roundIndex === 0 ? (
                  <TableCell
                    rowSpan={side.rounds.length}
                    className={cn(
                      "w-12 border-x bg-muted/20 px-1 py-2 text-center font-medium tabular-nums",
                      isSideDivider && "border-b border-b-foreground/20",
                    )}
                  >
                    {`+${sideOut}`}
                  </TableCell>
                ) : null}
                {backNine.map((hole) => {
                  const result = hole.playerScores.find(
                    (s) => s.roundId === round.id,
                  );
                  return (
                    <TableCell
                      key={hole.hole}
                      className="px-1 py-2 text-center tabular-nums"
                    >
                      <NetScore
                        score={result?.netScore ?? null}
                        adjusted={(result?.receivedStrokes ?? 0) > 0}
                        wonHole={result?.wonHole ?? false}
                      />
                    </TableCell>
                  );
                })}
                {roundIndex === 0 ? (
                  <TableCell
                    rowSpan={side.rounds.length}
                    className={cn(
                      "w-12 border-x bg-muted/20 px-1 py-2 text-center font-medium tabular-nums",
                      isSideDivider && "border-b border-b-foreground/20",
                    )}
                  >
                    {`+${sideIn}`}
                  </TableCell>
                ) : null}
                {roundIndex === 0 ? (
                  <TableCell
                    rowSpan={side.rounds.length}
                    className={cn(
                      "w-12 border-x bg-muted/30 px-1 py-2 text-center font-semibold tabular-nums",
                      isSideDivider && "border-b border-b-foreground/20",
                    )}
                  >
                    {`+${sideTotal}`}
                  </TableCell>
                ) : null}
              </TableRow>
            ));
          })}
        </TableBody>
      </Table>
    </TableFrame>
  );
}

function MatchPlayNineTable({
  label,
  holes,
  sides,
}: {
  label: string;
  holes: MatchPlayHoleView[];
  sides: MatchPlaySideView[];
}) {
  const roundTotals = new Map<number, number>();
  sides.forEach((side) =>
    side.rounds.forEach((round) => {
      const total = holes.reduce((count, hole) => {
        const result = hole.playerScores.find(
          (playerScore) => playerScore.roundId === round.id,
        );
        return count + (result?.wonHole ? 1 : 0);
      }, 0);
      roundTotals.set(round.id, total);
    }),
  );

  return (
    <div className="flex flex-col gap-3">
      <TableFrame className="w-full sm:w-fit">
        <Table className="w-full sm:w-max">
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="w-12 border-r bg-muted/60 px-2 text-center">
                Hole
              </TableHead>
              {sides.flatMap((side, sideIndex) =>
                side.rounds.map((round, roundIndex) => (
                  <TableHead
                    key={round.id}
                    className={cn(
                      "w-14 px-1 text-center sm:w-16",
                      sideIndex > 0 &&
                        roundIndex === 0 &&
                        "border-l border-l-foreground/20",
                    )}
                  >
                    <span className="block truncate">
                      {formatRoundInitials(round)}
                    </span>
                  </TableHead>
                )),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {holes.map((hole) => (
              <TableRow key={hole.hole}>
                <TableCell className="border-r bg-muted/40 px-2 text-center text-base font-medium tabular-nums">
                  {hole.hole}
                </TableCell>
                {sides.flatMap((side, sideIndex) =>
                  side.rounds.map((round, roundIndex) => {
                    const result = hole.playerScores.find(
                      (playerScore) => playerScore.roundId === round.id,
                    );

                    return (
                      <TableCell
                        key={round.id}
                        className={cn(
                          "px-1 text-center text-base tabular-nums",
                          sideIndex > 0 &&
                            roundIndex === 0 &&
                            "border-l border-l-foreground/20",
                        )}
                      >
                        <NetScore
                          score={result?.netScore ?? null}
                          adjusted={(result?.receivedStrokes ?? 0) > 0}
                          wonHole={result?.wonHole ?? false}
                        />
                      </TableCell>
                    );
                  }),
                )}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell
                colSpan={1}
                className="border-r bg-muted/60 px-2 text-center text-base font-medium text-muted-foreground"
              >
                {label}
              </TableCell>
              {sides.map((side, sideIndex) => {
                const sideTotal = side.rounds.reduce(
                  (sum, round) => sum + (roundTotals.get(round.id) ?? 0),
                  0,
                );
                return (
                  <TableCell
                    key={side.id}
                    colSpan={side.rounds.length}
                    className={cn(
                      "px-1 text-center text-base font-medium tabular-nums",
                      sideIndex > 0 && "border-l border-l-foreground/20",
                    )}
                  >
                    {`+${sideTotal}`}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableFooter>
        </Table>
      </TableFrame>
    </div>
  );
}

function NetScore({
  score,
  adjusted,
  wonHole,
}: {
  score: number | null;
  adjusted: boolean;
  wonHole: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-full border border-transparent text-foreground tabular-nums",
        wonHole && "border-foreground",
        adjusted && "text-red-600 dark:text-red-500",
      )}
    >
      {formatScore(score)}
    </span>
  );
}

/** Join semantic results to names, images and labels for rendering. */
export function toMatchPlayView(
  contest: ScoredContest,
  rounds: NetScoringRound[],
  storedTeams: StoredMatchPlayTeam[],
): MatchPlayView {
  const roundsById = new Map(
    [...rounds, ...storedTeams.flatMap((side) => side.rounds)].map((round) => [
      round.id,
      round,
    ]),
  );
  const storedTeamsById = new Map(storedTeams.map((side) => [side.id, side]));
  return {
    ...contest,
    sides: contest.sides.map((side) => {
      const sideRounds = side.roundIds.map((id) =>
        required(roundsById.get(id), `Round ${id}`),
      );
      if (side.identity.kind === "team") {
        const stored = required(
          storedTeamsById.get(side.identity.matchTeamId),
          `Match Side ${side.identity.matchTeamId}`,
        );
        const initials = formatTeamPlayerInitials({ rounds: sideRounds });
        return {
          ...side,
          name: initials,
          label: formatStoredTeamName(stored.name),
          initials,
          image: sideRounds.find((round) => round.image)?.image ?? null,
          rounds: sideRounds,
        };
      }
      const round = sideRounds[0];
      const name = displayName({ ...round, email: null });
      return {
        ...side,
        name,
        label: round.firstName || name.split(" ")[0] || name,
        initials: getInitials({ ...round, email: null }),
        image: round.image,
        rounds: sideRounds,
      };
    }),
  };
}

function getSideTone(
  side: MatchPlaySideView,
  status: MatchPlayStatus,
): SideTone {
  if (status.leadingSideId == null || status.holesUp === 0) return "neutral";
  return status.leadingSideId === side.id ? "winning" : "losing";
}

function formatMatchStatusSubtext({
  side,
  matchPlay,
}: {
  side: MatchPlaySideView;
  matchPlay: MatchPlayView;
}) {
  if (matchPlay.state === "unstarted") return undefined;
  if (matchPlay.state === "complete") return "Final";
  if (
    matchPlay.state === "closed" &&
    side.id === matchPlay.finalStatus.leadingSideId
  ) {
    return `${matchPlay.finalStatus.holesUp} & ${matchPlay.holesRemaining}`;
  }
  return `Thru ${matchPlay.holesCompleted}`;
}

function formatSideMatchStatus(
  side: MatchPlaySideView,
  status: MatchPlayStatus,
) {
  if (status.leadingSideId == null || status.holesUp === 0) return "AS";
  return `${status.holesUp} ${status.leadingSideId === side.id ? "UP" : "DN"}`;
}

function formatSideSecondary(side: MatchPlaySideView) {
  return `${side.holesWon} ${side.holesWon === 1 ? "hole" : "holes"} won`;
}

function formatRoundLabel(round: NetScoringRound) {
  const name = displayName({ ...round, email: null });
  return round.firstName || name.split(" ")[0] || name;
}

function formatRoundInitials(round: NetScoringRound) {
  return getInitials({ ...round, email: null });
}

function formatTeamPlayerInitials(side: { rounds: NetScoringRound[] }) {
  return side.rounds
    .map((round) => getInitials({ ...round, email: null }))
    .join(" · ");
}

function formatStoredTeamName(name: string) {
  if (name === "Side 1") return "Side A";
  if (name === "Side 2") return "Side B";
  return name;
}

function formatScore(score: number | null) {
  return score == null ? "-" : score;
}
