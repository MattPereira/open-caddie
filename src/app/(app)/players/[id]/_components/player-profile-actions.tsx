"use client";

import { useState } from "react";
import { Edit03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import type { EditablePlayer } from "@/modules/players/server";
import { PlayerSheet } from "../../_components/player-sheet";
import { SignInLinkButton } from "./sign-in-link-button";
import { ViewAsPlayerButton } from "./view-as-player-button";

export function PlayerProfileActions({
  player,
  canManagePlayers,
  canViewAsPlayer,
}: {
  player: EditablePlayer;
  canManagePlayers: boolean;
  canViewAsPlayer: boolean;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div className="relative flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
      <Button
        variant="secondary"
        size="xl"
        className="w-full sm:w-auto"
        onClick={() => setSheetOpen(true)}
      >
        <HugeiconsIcon icon={Edit03Icon} data-icon="inline-start" />
        Edit Player
      </Button>
      {canManagePlayers ? <SignInLinkButton playerId={player.id} /> : null}
      {canViewAsPlayer ? <ViewAsPlayerButton playerId={player.id} /> : null}
      <PlayerSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        mode="edit"
        player={player}
        canManagePlayers={canManagePlayers}
      />
    </div>
  );
}
