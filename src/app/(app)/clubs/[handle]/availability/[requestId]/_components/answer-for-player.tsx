"use client";

import { useRouter } from "next/navigation";

import { answerForPlayer } from "@/app/(app)/clubs/actions";
import type { AskedPlayer } from "@/modules/availability/server";
import { AnswerDays } from "./answer-days";
import type { RequestDay } from "../../_components/day-grid";
import { EmailOptOutSwitch } from "./email-opt-out-switch";

export function AnswerForPlayer({
  clubId,
  requestId,
  days,
  player,
  returnPath,
}: {
  clubId: number;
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
        noneOfThese: "Can't play any",
        playerLabel: player.name,
      }}
      leave={{ href: returnPath, label: "Go back" }}
      canCancel
      saveAnswer={(canPlayDays) =>
        answerForPlayer({ requestId, playerId: player.playerId, canPlayDays })
      }
      onSaved={() => router.push(returnPath)}
    >
      <EmailOptOutSwitch clubId={clubId} player={player} />
    </AnswerDays>
  );
}
