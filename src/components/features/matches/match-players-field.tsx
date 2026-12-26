import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { GuestBadge } from "@/components/features/players/guest-badge";
import type { PlayerCardPlayer } from "@/components/features/players/player-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, FieldLegend, FieldSet } from "@/components/ui/field";
import { FormField } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { matchFormatPolicy } from "@/modules/matches";
import { displayName, getInitials } from "@/modules/players";
import type { MatchFormValues } from "@/app/(app)/matches/schema";
import { rosterFromSides, seatPlayer } from "./team-assignment";

export type MatchPlayerOption = PlayerCardPlayer & { id: string };

type Seat = { side: number; seat: number };

const NOBODY: ReadonlySet<string> = new Set();
const TEAM_NAMES = ["Team A", "Team B"];

export function MatchPlayersField({
  players,
  lockedPlayerIds = NOBODY,
  legendClassName,
}: {
  players: MatchPlayerOption[];
  lockedPlayerIds?: ReadonlySet<string>;
  legendClassName?: string;
}) {
  const { control, setValue, formState } = useFormContext<MatchFormValues>();
  const [format, playerIds, teamOnePlayerIds, teamTwoPlayerIds] = useWatch({
    control,
    name: ["format", "playerIds", "teamOnePlayerIds", "teamTwoPlayerIds"],
  });
  const [openSeat, setOpenSeat] = useState<Seat>({ side: 0, seat: 0 });
  const [isChoosing, setIsChoosing] = useState(false);

  const { playerCount } = matchFormatPolicy(format);
  const hasTeams = format === "four_ball_match_play";
  const sides = hasTeams ? [teamOnePlayerIds, teamTwoPlayerIds] : [playerIds];
  const seatsPerSide = playerCount / sides.length;
  const firstEmptySide = sides.findIndex((side) => side.length < seatsPerSide);

  const changeSides = (next: string[][]) => {
    const roster = rosterFromSides(next);
    const options = { shouldDirty: true };
    setValue("teamOnePlayerIds", roster.teamOnePlayerIds, options);
    setValue("teamTwoPlayerIds", roster.teamTwoPlayerIds, options);
    setValue("playerIds", roster.playerIds, {
      ...options,
      shouldValidate: formState.isSubmitted,
    });
  };

  const choose = (seat: Seat) => {
    setOpenSeat(seat);
    setIsChoosing(true);
  };

  return (
    <FormField
      control={control}
      name="playerIds"
      render={({ field, fieldState }) => (
        <FieldSet className="gap-3">
          <FieldLegend variant="label" className={legendClassName}>
            Players
          </FieldLegend>
          {sides.map((side, sideIndex) => (
            <div
              key={sideIndex}
              role={hasTeams ? "group" : undefined}
              aria-label={hasTeams ? TEAM_NAMES[sideIndex] : undefined}
              className="flex flex-col gap-2"
            >
              {hasTeams ? (
                <span aria-hidden className="text-sm text-muted-foreground">
                  {TEAM_NAMES[sideIndex]}
                </span>
              ) : null}
              {Array.from({ length: seatsPerSide }, (_, seat) => (
                <PlayerSeat
                  key={seat}
                  player={players.find(({ id }) => id === side[seat])}
                  isInvalid={fieldState.invalid}
                  canRemove={!lockedPlayerIds.has(side[seat])}
                  buttonRef={
                    sideIndex === firstEmptySide && seat === side.length
                      ? field.ref
                      : undefined
                  }
                  onChoose={() => choose({ side: sideIndex, seat })}
                  onRemove={() =>
                    changeSides(
                      sides.map((ids) => ids.filter((id) => id !== side[seat])),
                    )
                  }
                />
              ))}
            </div>
          ))}
          <FieldError errors={[fieldState.error]} />
          <PlayerDialog
            title={
              hasTeams
                ? `Choose a Player for ${TEAM_NAMES[openSeat.side]}`
                : "Choose a Player"
            }
            open={isChoosing}
            onOpenChange={setIsChoosing}
            options={seatOptions({
              players,
              sides,
              openSeat,
              lockedPlayerIds,
            })}
            onSelect={(playerId) => {
              changeSides(
                seatPlayer(sides, openSeat.side, openSeat.seat, playerId),
              );
              setIsChoosing(false);
            }}
          />
        </FieldSet>
      )}
    />
  );
}

type SeatOption = {
  player: MatchPlayerOption;
  isSeatedHere: boolean;
  team: string | null;
};

function seatOptions({
  players,
  sides,
  openSeat,
  lockedPlayerIds,
}: {
  players: MatchPlayerOption[];
  sides: string[][];
  openSeat: Seat;
  lockedPlayerIds: ReadonlySet<string>;
}): SeatOption[] {
  const occupantId = sides[openSeat.side]?.[openSeat.seat];
  const onlySwaps = lockedPlayerIds.has(occupantId);

  return players.flatMap((player) => {
    const side = sides.findIndex((ids) => ids.includes(player.id));
    const isSeatedHere = player.id === occupantId;
    if (side === openSeat.side && !isSeatedHere) return [];
    if (side === -1 && onlySwaps) return [];
    return [
      {
        player,
        isSeatedHere,
        team: side === -1 || isSeatedHere ? null : TEAM_NAMES[side],
      },
    ];
  });
}

function PlayerSeat({
  player,
  isInvalid,
  canRemove,
  buttonRef,
  onChoose,
  onRemove,
}: {
  player: MatchPlayerOption | undefined;
  isInvalid: boolean;
  canRemove: boolean;
  buttonRef?: React.Ref<HTMLButtonElement>;
  onChoose: () => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center rounded-lg border",
        !player && "border-dashed border-input",
        !player && isInvalid && "border-destructive",
      )}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={onChoose}
        className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-left text-base outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {player ? (
          <>
            <PlayerFace player={player} />
            <span className="truncate font-medium">{displayName(player)}</span>
            {player.isGuest ? <GuestBadge /> : null}
            <span className="sr-only">(change Player)</span>
          </>
        ) : (
          <>
            <span className="flex size-9 shrink-0 items-center justify-center text-muted-foreground">
              <HugeiconsIcon icon={Add01Icon} className="size-5" aria-hidden />
            </span>
            <span className="text-muted-foreground">Add Player</span>
          </>
        )}
      </button>
      {player && canRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xl"
          className="mr-1 text-muted-foreground"
          aria-label={`Remove ${displayName(player)}`}
          onClick={onRemove}
        >
          <HugeiconsIcon icon={Cancel01Icon} aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}

function PlayerDialog({
  title,
  open,
  onOpenChange,
  options,
  onSelect,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: SeatOption[];
  onSelect: (playerId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="top-4 translate-y-0 gap-2 p-2 sm:top-24"
      >
        <DialogHeader className="px-2 pt-2 pr-10">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Command filter={matchesName} className="p-0">
          <div className="**:data-[slot=input-group]:h-12!">
            <CommandInput
              aria-label="Search Players"
              placeholder="Search Players..."
              className="text-base"
            />
          </div>
          <CommandList className="max-h-[45svh]">
            <CommandEmpty>No Players match your search.</CommandEmpty>
            <CommandGroup>
              {options.map(({ player, isSeatedHere, team }) => (
                <CommandItem
                  key={player.id}
                  value={player.id}
                  keywords={searchNames(player)}
                  data-checked={isSeatedHere}
                  onSelect={() => onSelect(player.id)}
                  className="min-h-12 gap-3 text-base"
                >
                  <PlayerFace player={player} />
                  <span className="truncate">{displayName(player)}</span>
                  {player.isGuest ? <GuestBadge /> : null}
                  {team ? (
                    <span className="ml-auto shrink-0 text-sm text-muted-foreground">
                      {team}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function PlayerFace({ player }: { player: MatchPlayerOption }) {
  return (
    <Avatar aria-hidden className="size-9 shrink-0">
      {player.image ? <AvatarImage src={player.image} alt="" /> : null}
      <AvatarFallback>{getInitials(player)}</AvatarFallback>
    </Avatar>
  );
}

function searchNames(player: MatchPlayerOption) {
  return [
    displayName(player),
    player.username ?? "",
    player.firstName ?? "",
    player.lastName ?? "",
  ];
}

function matchesName(_value: string, search: string, names: string[] = []) {
  return names.join(" ").toLowerCase().includes(search.trim().toLowerCase())
    ? 1
    : 0;
}
