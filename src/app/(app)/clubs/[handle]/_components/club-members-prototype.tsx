"use client";

// PROTOTYPE (#345): three variants of the Club Members add/remove UI on
// /clubs/[handle], switchable via ?variant=A|B|C. Writes are stubbed in memory;
// reload resets. Throw away once a variant wins.
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Cancel01Icon,
  Tick02Icon,
  UserAdd01Icon,
  UserEdit01Icon,
  UserMultipleIcon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";

import { ClubMembersBrowser } from "@/app/(app)/clubs/[handle]/_components/club-members-browser";
import { CardGrid } from "@/components/shared/card-grid";
import { PlayerCard } from "@/components/domain/player-card";
import { PrototypeSwitcher } from "@/components/shared/prototype-switcher";
import { SearchInput } from "@/components/shared/search-input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { displayName, getInitials } from "@/modules/players";

type Player = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  image: string | null;
  isPlatformAdmin: boolean;
  roundsCount: number;
  greeniesCount: number;
};

const VARIANTS = [
  { key: "A", name: "Inline add + row remove" },
  { key: "B", name: "Manage mode checklist" },
  { key: "C", name: "Roster sheet" },
];

export function ClubMembersPrototype({
  clubName,
  members: initialMembers,
  players,
  isAdmin,
}: {
  clubName: string;
  members: Player[];
  players: Player[];
  isAdmin: boolean;
}) {
  const variant = useSearchParams().get("variant") ?? "A";
  const [memberIds, setMemberIds] = useState(
    () => new Set(initialMembers.map((m) => m.id)),
  );
  const byId = useMemo(() => {
    const map = new Map(players.map((p) => [p.id, p]));
    for (const m of initialMembers) map.set(m.id, m);
    return map;
  }, [players, initialMembers]);
  const all = useMemo(
    () =>
      [...byId.values()].sort((a, b) =>
        displayName(a).localeCompare(displayName(b)),
      ),
    [byId],
  );
  const members = all.filter((p) => memberIds.has(p.id));
  const nonMembers = all.filter((p) => !memberIds.has(p.id));

  const add = (id: string) => setMemberIds((s) => new Set(s).add(id));
  const remove = (id: string) =>
    setMemberIds((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });

  const props = { clubName, members, nonMembers, all, memberIds, add, remove };

  return (
    <>
      {!isAdmin ? (
        <ReadOnly members={members} />
      ) : variant === "B" ? (
        <VariantB {...props} />
      ) : variant === "C" ? (
        <VariantC {...props} />
      ) : (
        <VariantA {...props} />
      )}
      <PrototypeSwitcher variants={VARIANTS} />
    </>
  );
}

type VariantProps = {
  clubName: string;
  members: Player[];
  nonMembers: Player[];
  all: Player[];
  memberIds: Set<string>;
  add: (id: string) => void;
  remove: (id: string) => void;
};

function MembersHeading({
  count,
  children,
}: {
  count: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="flex items-center gap-2 text-xl font-semibold tracking-normal">
        <HugeiconsIcon icon={UserMultipleIcon} className="size-5" aria-hidden />
        Members
      </h2>
      <Badge variant="secondary" className="tabular-nums">
        {count}
      </Badge>
      {children ? <div className="ml-auto">{children}</div> : null}
    </div>
  );
}

function ReadOnly({ members }: { members: Player[] }) {
  return (
    <section className="flex flex-col gap-3">
      <MembersHeading count={members.length} />
      <ClubMembersBrowser members={members} />
    </section>
  );
}

function PlayerAvatar({
  player,
  className,
}: {
  player: Player;
  className?: string;
}) {
  return (
    <Avatar className={cn("size-9", className)}>
      {player.image ? (
        <AvatarImage src={player.image} alt={displayName(player)} />
      ) : null}
      <AvatarFallback className="text-xs">{getInitials(player)}</AvatarFallback>
    </Avatar>
  );
}

function stats(p: Player) {
  return `${p.roundsCount} ${p.roundsCount === 1 ? "round" : "rounds"} · ${p.greeniesCount} ${p.greeniesCount === 1 ? "greenie" : "greenies"}`;
}

function matches(p: Player, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [displayName(p), p.username ?? "", p.firstName ?? "", p.lastName ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

/* ------------------------------------------------------------------ */
/* A: Add-member combobox in the section header; each card gets its own
   remove button. Removal is instant with an Undo strip, no confirm.   */
/* ------------------------------------------------------------------ */

function VariantA({ members, nonMembers, add, remove }: VariantProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [lastRemoved, setLastRemoved] = useState<Player | null>(null);
  const filtered = members.filter((m) => matches(m, query));

  return (
    <section className="flex flex-col gap-3">
      <MembersHeading count={members.length}>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline">
              <HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" />
              Add member
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="end">
            <Command>
              <CommandInput placeholder="Search players..." />
              <CommandList>
                <CommandEmpty>Every Player is already a member.</CommandEmpty>
                <CommandGroup>
                  {nonMembers.map((p) => (
                    <CommandItem
                      key={p.id}
                      value={`${displayName(p)} ${p.username ?? ""} ${p.id}`}
                      onSelect={() => {
                        add(p.id);
                        setLastRemoved(null);
                        setOpen(false);
                      }}
                      className="gap-3"
                    >
                      <PlayerAvatar player={p} className="size-7" />
                      <span className="truncate">{displayName(p)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </MembersHeading>

      {lastRemoved ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
          <span>
            Removed{" "}
            <span className="font-medium">{displayName(lastRemoved)}</span> from
            the Club.
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              add(lastRemoved.id);
              setLastRemoved(null);
            }}
          >
            Undo
          </Button>
        </div>
      ) : null}

      <SearchInput
        placeholder="Search members..."
        value={query}
        onValueChange={setQuery}
        wrapperClassName="w-full"
      />
      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
          {members.length === 0
            ? "No members yet. Add the first one above."
            : "No members match your search."}
        </p>
      ) : (
        <CardGrid>
          {filtered.map((m) => (
            <div key={m.id} className="relative">
              <PlayerCard
                player={m}
                href={`/players/${encodeURIComponent(m.id)}`}
              />
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label={`Remove ${displayName(m)} from the Club`}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  remove(m.id);
                  setLastRemoved(m);
                }}
              >
                <HugeiconsIcon icon={UserRemove01Icon} aria-hidden />
              </Button>
            </div>
          ))}
        </CardGrid>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* B: Read-only grid until the admin enters Manage mode, which swaps it
   for one dense checklist of every Player. Ticking = membership.      */
/* ------------------------------------------------------------------ */

function VariantB({ members, all, memberIds, add, remove }: VariantProps) {
  const [managing, setManaging] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"all" | "members">("all");
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  // Rows unticked under the Members tab stay put until the view changes, so a
  // mis-tap can be undone in place instead of the row vanishing.
  const [keep, setKeep] = useState<Set<string>>(() => new Set());
  const changeView = () => setKeep(new Set());

  // Stub for the server action: a short delay so the row's saving state shows.
  const toggle = (id: string, makeMember: boolean) => {
    setSaving((s) => new Set(s).add(id));
    if (!makeMember) setKeep((s) => new Set(s).add(id));
    window.setTimeout(() => {
      if (makeMember) add(id);
      else remove(id);
      setSaving((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }, 450);
  };

  if (!managing) {
    return (
      <section className="flex flex-col gap-3">
        <MembersHeading count={members.length}>
          <Button variant="outline" onClick={() => setManaging(true)}>
            <HugeiconsIcon icon={UserEdit01Icon} data-icon="inline-start" />
            Manage
          </Button>
        </MembersHeading>
        <ClubMembersBrowser members={members} />
      </section>
    );
  }

  const rows = all.filter(
    (p) =>
      matches(p, query) &&
      (scope === "all" || memberIds.has(p.id) || keep.has(p.id)),
  );

  return (
    <section className="flex flex-col">
      <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-3 bg-background px-4 pt-3 pb-3 sm:-mx-8 sm:px-8">
        <MembersHeading count={members.length}>
          <Button
            onClick={() => {
              setManaging(false);
              changeView();
            }}
          >
            <HugeiconsIcon icon={Tick02Icon} data-icon="inline-start" />
            Done
          </Button>
        </MembersHeading>
        <p className="text-sm text-muted-foreground">
          Tick a Player to make them a Club Member. Changes save as you go.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            placeholder="Search players..."
            value={query}
            onValueChange={(q) => {
              setQuery(q);
              changeView();
            }}
            wrapperClassName="w-full"
          />
          <Tabs
            value={scope}
            onValueChange={(v) => {
              setScope(v as "all" | "members");
              changeView();
            }}
          >
            <TabsList className="w-full sm:w-fit">
              <TabsTrigger value="all" className="px-3 tabular-nums">
                All players {all.length}
              </TabsTrigger>
              <TabsTrigger value="members" className="px-3 tabular-nums">
                Members {members.length}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      <ul className="mt-3 divide-y overflow-hidden rounded-lg border">
        {rows.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-muted-foreground">
            {query
              ? `No players match “${query.trim()}”.`
              : "No members yet. Switch to All players and tick the first one."}
          </li>
        ) : (
          rows.map((p) => {
            const checked = memberIds.has(p.id);
            const isSaving = saving.has(p.id);
            return (
              <li key={p.id}>
                <label
                  className={cn(
                    "flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-muted/50",
                    checked && "bg-primary/5 hover:bg-primary/10",
                    isSaving && "cursor-wait",
                  )}
                >
                  <span className="flex size-5 shrink-0 items-center justify-center">
                    {isSaving ? (
                      <Spinner className="text-muted-foreground" />
                    ) : (
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => toggle(p.id, v === true)}
                        aria-label={`${displayName(p)} is a Club Member`}
                      />
                    )}
                  </span>
                  <PlayerAvatar player={p} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {displayName(p)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground tabular-nums">
                      {stats(p)}
                    </span>
                  </span>
                </label>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* C: The page stays read-only; one "Edit roster" button opens a sheet
   with two stacked lists, Members (remove) and Other Players (add).   */
/* ------------------------------------------------------------------ */

function VariantC({
  clubName,
  members,
  nonMembers,
  add,
  remove,
}: VariantProps) {
  const [query, setQuery] = useState("");
  const shownMembers = members.filter((p) => matches(p, query));
  const shownOthers = nonMembers.filter((p) => matches(p, query));

  return (
    <section className="flex flex-col gap-3">
      <MembersHeading count={members.length}>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">
              <HugeiconsIcon icon={UserMultipleIcon} data-icon="inline-start" />
              Edit roster
            </Button>
          </SheetTrigger>
          <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
            <SheetHeader className="border-b">
              <SheetTitle>{clubName} roster</SheetTitle>
              <SheetDescription>
                Only Club Members count toward Standings. Playing a Tournament
                never adds anyone.
              </SheetDescription>
              <SearchInput
                placeholder="Search players..."
                value={query}
                onValueChange={setQuery}
                wrapperClassName="mt-2 w-full"
              />
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4 pb-6">
              <RosterGroup title={`Members (${members.length})`}>
                {shownMembers.map((p) => (
                  <RosterRow key={p.id} player={p}>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${displayName(p)}`}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => remove(p.id)}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} aria-hidden />
                    </Button>
                  </RosterRow>
                ))}
                {shownMembers.length === 0 ? <RosterEmpty /> : null}
              </RosterGroup>
              <RosterGroup title="Other Players">
                {shownOthers.map((p) => (
                  <RosterRow key={p.id} player={p}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => add(p.id)}
                    >
                      <HugeiconsIcon
                        icon={Add01Icon}
                        data-icon="inline-start"
                      />
                      Add
                    </Button>
                  </RosterRow>
                ))}
                {shownOthers.length === 0 ? <RosterEmpty /> : null}
              </RosterGroup>
            </div>
          </SheetContent>
        </Sheet>
      </MembersHeading>
      <ClubMembersBrowser members={members} />
    </section>
  );
}

function RosterGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      <h3 className="mb-1 text-xs font-medium text-muted-foreground tabular-nums">
        {title}
      </h3>
      <ul className="divide-y">{children}</ul>
    </div>
  );
}

function RosterRow({
  player,
  children,
}: {
  player: Player;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      <PlayerAvatar player={player} className="size-8" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {displayName(player)}
      </span>
      {children}
    </li>
  );
}

function RosterEmpty() {
  return (
    <li className="py-4 text-center text-sm text-muted-foreground">None</li>
  );
}
