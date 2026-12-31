"use client";

import { useRouter } from "next/navigation";

import { answerForPlayer } from "@/app/(app)/clubs/actions";
import type { AskedPlayer } from "@/modules/availability/server";
import { AnswerDays } from "./answer-days";
import type { RequestDay } from "./day-grid";

export function AnswerForPlayer({
  requestId,
  days,
  player,
  returnPath,
}: {
  requestId: number;
  days: RequestDay[];
  player: AskedPlayer;
  returnPath: string;
}) {
  const router = useRouter();

  return (
    <AnswerDays
      days={days}
      player={player}
      wording={{
        title: `${player.name}'s Availability`,
        hint: "Tap the days they can play.",
        noneOfThese: "They can't play any of these",
        playerLabel: player.name,
      }}
      leave={{ href: returnPath, label: "Go back" }}
      saveAnswer={(canPlayDays) =>
        answerForPlayer({ requestId, playerId: player.playerId, canPlayDays })
      }
      onSaved={() => router.push(returnPath)}
    />
  );
}
