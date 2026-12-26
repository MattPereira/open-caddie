"use client";

import { useState } from "react";
import { Edit03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import type { CourseOption } from "@/components/features/courses/course-option";
import type { MatchPlayerOption } from "../../_components/match-players-field";
import { Button } from "@/components/ui/button";
import {
  MatchSheet,
  type MatchSheetMatch,
} from "../../_components/match-sheet";

type EditMatchButtonProps = {
  match: MatchSheetMatch;
  courses: CourseOption[];
  players: MatchPlayerOption[];
};

export function EditMatchButton({
  match,
  courses,
  players,
}: EditMatchButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Edit match"
        onClick={() => setOpen(true)}
      >
        <HugeiconsIcon icon={Edit03Icon} aria-hidden />
      </Button>
      <MatchSheet
        open={open}
        onOpenChange={setOpen}
        match={match}
        courses={courses}
        players={players}
      />
    </>
  );
}
