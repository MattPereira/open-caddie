"use client";

import { useState } from "react";

import { CreateButton } from "@/components/layout/create-button";
import { PlayerSheet } from "./player-sheet";

export function CreatePlayerButton() {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <CreateButton noun="Player" onClick={() => setSheetOpen(true)}>
        Create
      </CreateButton>
      <PlayerSheet open={sheetOpen} onOpenChange={setSheetOpen} mode="create" />
    </>
  );
}
