"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatScore } from "@/components/features/scores/round-scores-card";
import { GuestBadge } from "@/components/features/players/guest-badge";
import { formatPosition } from "@/lib/position";
import { comparePlayers } from "@/modules/players";
import { toRoundScoreRow, type RoundScoresTableRound } from "@/modules/rounds";
import type { StrokeIndexHole } from "@/modules/rounds/server";
import { formatNetToPar, tournamentLeaderboard } from "@/modules/tournaments";

export type TournamentLeaderboardRound = RoundScoresTableRound & {
  playerId: string;
  isGuest: boolean;
};

export function TournamentLeaderboardDialog({
  currentRoundId,
  rounds,
  holes,
}: {
  currentRoundId: number;
  rounds?: TournamentLeaderboardRound[];
  holes: StrokeIndexHole[];
}) {
  if (!rounds?.length) return null;

  const leaderboardRows = toLeaderboardRows(rounds, holes);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" className="flex-1" size="xl">
          Scoreboard
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-1.5rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tournament leaderboard</DialogTitle>
          <DialogDescription>
            Live Net to Par from the scores entered so far.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-hidden rounded-lg ring-1 ring-border">
          <Table className="table-fixed max-sm:[&_td]:px-1 max-sm:[&_th]:px-1">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Player</TableHead>
                <TableHead className="w-10 text-center sm:w-16">Thru</TableHead>
                <TableHead className="w-13 text-right sm:w-16">
                  Net<span className="sr-only"> to Par</span>
                </TableHead>
                <TableHead className="w-9 text-right sm:w-16">Str</TableHead>
                <TableHead className="w-12 text-right sm:w-16">Putts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaderboardRows.map((leaderboardRow) => (
                <TableRow
                  key={leaderboardRow.roundId}
                  data-state={
                    leaderboardRow.roundId === currentRoundId
                      ? "selected"
                      : undefined
                  }
                >
                  <TableCell className="font-medium whitespace-normal">
                    <span className="flex min-w-0 items-center gap-1 sm:gap-2">
                      <span className="w-6 shrink-0 text-center tabular-nums">
                        {leaderboardRow.position ?? "—"}
                      </span>
                      <span className="flex min-w-0 flex-col items-start gap-x-2 gap-y-1 sm:flex-row sm:items-center">
                        <span className="max-w-full wrap-break-word">
                          {leaderboardRow.playerName}
                        </span>
                        {leaderboardRow.isGuest ? <GuestBadge /> : null}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">
                    {formatScore(leaderboardRow.thru)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {leaderboardRow.netToPar ?? "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatScore(leaderboardRow.strokes)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatScore(leaderboardRow.putts)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function toLeaderboardRows(
  rounds: TournamentLeaderboardRound[],
  holes: StrokeIndexHole[],
) {
  const strokeIndexByHole = new Map(
    holes.map(({ hole, strokeIndex }) => [hole, strokeIndex]),
  );
  const ranked = tournamentLeaderboard(
    rounds.map((round) => ({
      ...round,
      scores: round.scores.map((score) => ({
        ...score,
        strokeIndex: strokeIndexByHole.get(score.hole) ?? null,
      })),
    })),
  );
  const rankedIds = new Set(ranked.map(({ round }) => round.id));
  const unranked = rounds
    .filter((round) => !rankedIds.has(round.id))
    .sort(comparePlayers);

  return [
    ...ranked.map((entry) => ({
      ...toPlayerTotals(entry.round),
      position: formatPosition(entry),
      thru: entry.thru,
      netToPar: formatNetToPar(entry.netToPar),
    })),
    ...unranked.map((round) => ({
      ...toPlayerTotals(round),
      position: null,
      thru: null,
      netToPar: null,
    })),
  ];
}

function toPlayerTotals(round: TournamentLeaderboardRound) {
  const { playerName, metrics } = toRoundScoreRow(round);
  return {
    roundId: round.id,
    playerName,
    isGuest: round.isGuest,
    strokes: metrics.strokes.total,
    putts: metrics.putts.total,
  };
}
