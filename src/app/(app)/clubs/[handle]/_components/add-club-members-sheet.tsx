"use client";

import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

import { PlayerCard } from "@/components/features/players/player-card";
import { SearchInput } from "@/components/generic/search-input";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { displayName, type NamedPlayer } from "@/modules/players";
import { addClubMember } from "../../actions";
import { filterPlayers } from "./filter-players";

export type ClubMemberCandidate = NamedPlayer & {
  id: string;
  image: string | null;
  platformAdmin: boolean;
};

export function AddClubMembersSheet({
  open,
  onOpenChangeAction,
  club,
  players,
  memberIds,
}: {
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
  club: { id: number; name: string };
  players: ClubMemberCandidate[];
  memberIds: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const candidates = useMemo(
    () =>
      players.filter(
        (player) => !memberIds.has(player.id) || addedIds.has(player.id),
      ),
    [players, memberIds, addedIds],
  );
  const filtered = useMemo(
    () => filterPlayers(candidates, query.trim().toLowerCase()),
    [candidates, query],
  );

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery("");
      setAddedIds(new Set());
      setError(null);
    }
    onOpenChangeAction(next);
  };

  const add = async (player: ClubMemberCandidate) => {
    setError(null);
    setPendingIds((ids) => new Set(ids).add(player.id));
    const result = await addClubMember({
      clubId: club.id,
      playerId: player.id,
    });
    setPendingIds((ids) => {
      const next = new Set(ids);
      next.delete(player.id);
      return next;
    });
    if (result.ok) {
      setAddedIds((ids) => new Set(ids).add(player.id));
    } else {
      setError(`Couldn't add ${displayName(player)}. ${result.error}`);
    }
  };

  const addedCount = addedIds.size;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Add members</SheetTitle>
          <SheetDescription>
            Tap a Player to make them a member of {club.name}.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
          <SearchInput
            placeholder="Search players..."
            value={query}
            onValueChange={setQuery}
            wrapperClassName="w-full"
          />
          {error ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
          <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 py-1">
            {candidates.length === 0 ? (
              <EmptyRow
                message={`Every Player is already a ${club.name} member.`}
              />
            ) : filtered.length === 0 ? (
              <EmptyRow message="No players match your search." />
            ) : (
              filtered.map((player) => (
                <CandidateRow
                  key={player.id}
                  player={player}
                  added={addedIds.has(player.id)}
                  pending={pendingIds.has(player.id)}
                  onAdd={() => add(player)}
                />
              ))
            )}
          </ul>
        </div>

        <SheetFooter className="border-t">
          <div className="flex items-center gap-3">
            <p
              aria-live="polite"
              className="text-sm text-muted-foreground tabular-nums"
            >
              {addedCount === 0 ? null : `${addedCount} added`}
            </p>
            <SheetClose asChild>
              <Button size="xl" className="ml-auto min-w-28">
                Done
              </Button>
            </SheetClose>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function CandidateRow({
  player,
  added,
  pending,
  onAdd,
}: {
  player: ClubMemberCandidate;
  added: boolean;
  pending: boolean;
  onAdd: () => void;
}) {
  const name = displayName(player);

  return (
    <li
      className={cn("relative rounded-xl", added && "ring-2 ring-primary")}
      aria-label={added ? `${name}, added` : undefined}
    >
      <PlayerCard
        player={player}
        size="sm"
        onClick={added || pending ? undefined : onAdd}
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full",
          added
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground",
        )}
      >
        {pending ? (
          <Spinner />
        ) : (
          <HugeiconsIcon icon={added ? Tick02Icon : Add01Icon} size={16} />
        )}
      </span>
    </li>
  );
}

function EmptyRow({ message }: { message: string }) {
  return (
    <li className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
      {message}
    </li>
  );
}
