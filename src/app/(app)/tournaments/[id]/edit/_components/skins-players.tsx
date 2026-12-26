"use client";

import { useOptimistic, useState, useTransition } from "react";

import { Switch } from "@/components/ui/switch";
import { PlayerCard } from "@/components/features/players/player-card";
import { displayName } from "@/modules/players";
import type { TournamentSkinsPlayer } from "@/modules/tournaments/server";
import { choosePlaysTournamentSkins } from "../../../actions";

export function SkinsPlayers({
  players,
}: {
  players: TournamentSkinsPlayer[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [chosen, showChoice] = useOptimistic<
    Record<number, boolean>,
    Record<number, boolean>
  >({}, (current, choice) => ({ ...current, ...choice }));
  const [, startTransition] = useTransition();

  if (players.length === 0) {
    return (
      <p className="py-2 text-sm text-muted-foreground">
        No players have been added to this tournament.
      </p>
    );
  }

  const choose = (roundId: number, playsTournamentSkins: boolean) => {
    setError(null);
    startTransition(async () => {
      showChoice({ [roundId]: playsTournamentSkins });
      const result = await choosePlaysTournamentSkins({
        roundId,
        playsTournamentSkins,
      });
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Turn off anyone who isn’t playing skins in this tournament.
      </p>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <ul className="flex flex-col gap-2">
        {players.map((player) => (
          <li key={player.roundId}>
            <PlayerCard
              player={player}
              size="sm"
              endSlot={
                <Switch
                  aria-label={`${displayName(player)} plays skins`}
                  checked={
                    chosen[player.roundId] ?? player.playsTournamentSkins
                  }
                  onCheckedChange={(plays) => choose(player.roundId, plays)}
                />
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
