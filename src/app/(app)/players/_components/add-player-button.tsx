"use client";

import { useState } from "react";
import { UserAdd02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { PlayerSheet } from "./player-sheet";

export function AddPlayerButton() {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Add player"
        onClick={() => setSheetOpen(true)}
      >
        <HugeiconsIcon icon={UserAdd02Icon} />
      </Button>
      <PlayerSheet open={sheetOpen} onOpenChange={setSheetOpen} mode="create" />
    </>
  );
}
