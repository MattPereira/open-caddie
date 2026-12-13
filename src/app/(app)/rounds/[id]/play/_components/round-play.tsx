"use client";

import { useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import type { RoundScoresTableRound } from "@/components/features/scores/round-scores-card";
import type {
  CourseHole,
  DisplayRound,
  RoundEvent,
} from "@/modules/rounds/server";
import type { MatchScoreboard } from "./live-scores";
import { eventPage } from "./play-rounds";
import { RoundScoresForm, type SettingsTee } from "./round-scores-form";
import { MAX_DELEGATES } from "./settings-dialog";
import { useDelegateRoundIds } from "./use-delegate-round-id";
import type { TournamentLeaderboardRound } from "./tournament-leaderboard-dialog";

export type PlayRound = RoundScoresTableRound &
  Pick<DisplayRound, "playerId" | "teeId" | "yards" | "isComplete"> &
  RoundEvent;

export type LeaderboardRound = PlayRound & TournamentLeaderboardRound;

export type PlayCourse = {
  name: string;
  holes: CourseHole[];
  tees: SettingsTee[];
};

type RoundPlayProps = {
  currentPlayerId: string;
  round: PlayRound;
  course: PlayCourse;
  leaderboardRounds?: LeaderboardRound[];
  scorableRounds: PlayRound[];
  prefillDelegateRoundIds?: readonly number[];
  canManage: boolean;
  matchScoreboard: MatchScoreboard<PlayRound> | null;
  courseRecords: ReactNode;
};

export function RoundPlay({
  currentPlayerId,
  round,
  course,
  leaderboardRounds,
  scorableRounds,
  prefillDelegateRoundIds,
  canManage,
  matchScoreboard,
  courseRecords,
}: RoundPlayProps) {
  const router = useRouter();
  const roundId = round.id;
  const prefill = useMemo(
    () => prefillDelegateRoundIds?.slice(0, MAX_DELEGATES),
    [prefillDelegateRoundIds],
  );
  const [delegateRoundIds, setDelegateRoundIds] = useDelegateRoundIds(
    roundId,
    prefill,
  );

  const event = eventPage(round);
  const summary = event
    ? { label: `View ${event.label.toLowerCase()}`, href: event.href }
    : { label: "Round summary", href: `/rounds/${roundId}` };

  return (
    <RoundScoresForm
      currentPlayerId={currentPlayerId}
      round={round}
      course={course}
      leaderboardRounds={leaderboardRounds}
      scorableRounds={scorableRounds}
      canManage={canManage}
      matchScoreboard={matchScoreboard}
      delegateRoundIds={delegateRoundIds}
      setDelegateRoundIdsAction={setDelegateRoundIds}
      onShowSummaryAction={() => router.push(summary.href)}
      summaryLabel={summary.label}
      courseRecords={courseRecords}
    />
  );
}
