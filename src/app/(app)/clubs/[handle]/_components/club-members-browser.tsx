"use client";

import { useMemo, useState, useTransition } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  UserAdd01Icon,
  UserMultipleIcon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";

import { CardGrid } from "@/components/generic/card-grid";
import { HoldToConfirmButton } from "@/components/generic/hold-to-confirm-button";
import { PlayerCard } from "@/components/features/players/player-card";
import { displayName, type NamedPlayer } from "@/modules/players";
import { filterPlayers } from "./filter-players";
import { SearchInput } from "@/components/generic/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { removeClubMember } from "../../actions";
import {
  AddClubMembersSheet,
  type ClubMemberCandidate,
} from "./add-club-members-sheet";

type ClubMember = NamedPlayer & {
  id: string;
  image: string | null;
  platformAdmin: boolean;
  roundsCount: number;
  greeniesCount: number;
};

type ClubMembersAdmin = {
  club: { id: number; name: string };
  players: ClubMemberCandidate[];
};

export function ClubMembersBrowser({
  members,
  admin,
}: {
  members: ClubMember[];
  admin: ClubMembersAdmin | null;
}) {
  const [query, setQuery] = useState("");
  const [managing, setManaging] = useState(false);
  const [adding, setAdding] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(
    () => filterPlayers(members, normalizedQuery),
    [members, normalizedQuery],
  );
  const memberIds = useMemo(
    () => new Set(members.map((member) => member.id)),
    [members],
  );
  const isManaging = admin != null && managing;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-normal">
          <HugeiconsIcon
            icon={UserMultipleIcon}
            className="size-5"
            aria-hidden
          />
          Members
        </h2>
        <Badge variant="secondary" className="tabular-nums">
          {members.length}
        </Badge>
        {admin ? (
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" onClick={() => setAdding(true)}>
              <HugeiconsIcon icon={UserAdd01Icon} aria-hidden />
              Add
            </Button>
            {members.length > 0 || isManaging ? (
              <Button
                variant={isManaging ? "secondary" : "ghost"}
                aria-pressed={isManaging}
                onClick={() => setManaging((on) => !on)}
              >
                {isManaging ? "Done" : "Manage"}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-4">
        <SearchInput
          placeholder="Search members..."
          value={query}
          onValueChange={setQuery}
          wrapperClassName="w-full"
        />

        {members.length === 0 ? (
          <MembersEmptyState
            message={
              admin
                ? "No members yet. Add the Players who belong to this Club."
                : "No members yet."
            }
          />
        ) : filtered.length === 0 ? (
          <MembersEmptyState message="No members match your search." />
        ) : (
          <CardGrid>
            {filtered.map((member) =>
              isManaging ? (
                <ManagedMemberCard
                  key={member.id}
                  member={member}
                  club={admin.club}
                />
              ) : (
                <PlayerCard
                  key={member.id}
                  player={member}
                  href={`/players/${encodeURIComponent(member.id)}`}
                />
              ),
            )}
          </CardGrid>
        )}
      </div>

      {admin ? (
        <AddClubMembersSheet
          open={adding}
          onOpenChangeAction={setAdding}
          club={admin.club}
          players={admin.players}
          memberIds={memberIds}
        />
      ) : null}
    </section>
  );
}

function ManagedMemberCard({
  member,
  club,
}: {
  member: ClubMember;
  club: ClubMembersAdmin["club"];
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const name = displayName(member);

  if (!confirming) {
    return (
      <PlayerCard
        player={member}
        endSlot={
          <Button
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Remove ${name}`}
            onClick={() => setConfirming(true)}
          >
            <HugeiconsIcon icon={UserRemove01Icon} aria-hidden />
          </Button>
        }
      />
    );
  }

  const remove = () =>
    startTransition(async () => {
      setError(null);
      const result = await removeClubMember({
        clubId: club.id,
        playerId: member.id,
      });
      if (!result.ok) setError(result.error);
    });

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="text-sm">
          <p className="font-medium">
            Remove {name} from {club.name}?
          </p>
          <p className="text-muted-foreground">
            Their Rounds stay, but stop counting toward this Club&apos;s
            Standings.
          </p>
        </div>
        {error ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
        <div className="flex gap-2 *:flex-1">
          <Button
            variant="outline"
            size="xl"
            disabled={isPending}
            onClick={() => {
              setError(null);
              setConfirming(false);
            }}
          >
            Cancel
          </Button>
          <HoldToConfirmButton
            onConfirmAction={remove}
            disabled={isPending}
            idleLabel={isPending ? "Removing…" : "Hold to remove"}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function MembersEmptyState({ message }: { message: string }) {
  return (
    <Card className="border-dashed">
      <CardContent className="py-10 text-center text-sm text-muted-foreground">
        {message}
      </CardContent>
    </Card>
  );
}
