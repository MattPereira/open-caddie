import { useMemo } from "react";
import { useFormContext } from "react-hook-form";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { PlayerCard } from "@/components/features/players/player-card";
import { SearchInput } from "@/components/generic/search-input";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { displayName } from "@/modules/players";
import type { MatchFormValues } from "@/app/(app)/matches/schema";
import type { CourseOption, MatchPlayerOption } from "./match-sheet";
import { selectClass } from "./select-class";

export function MatchPlayerPicker({
  tees,
  hasCourse,
  teesLocked,
  players,
  selectedPlayerIds,
  requiredPlayerCount,
  playerQuery,
  onPlayerQueryChange,
  onTogglePlayer,
  showTeamPicker,
  teamOnePlayerIds,
  teamTwoPlayerIds,
  onSetPlayerTeam,
}: {
  tees: CourseOption["tees"];
  hasCourse: boolean;
  teesLocked: boolean;
  players: MatchPlayerOption[];
  selectedPlayerIds: string[];
  requiredPlayerCount: number;
  playerQuery: string;
  onPlayerQueryChange: (query: string) => void;
  onTogglePlayer: (playerId: string) => void;
  showTeamPicker: boolean;
  teamOnePlayerIds: string[];
  teamTwoPlayerIds: string[];
  onSetPlayerTeam: (playerId: string, team: 1 | 2) => void;
}) {
  const { control } = useFormContext<MatchFormValues>();
  const selectedPlayers = players.filter((player) =>
    selectedPlayerIds.includes(player.id),
  );
  const filteredPlayers = useMemo(
    () => filterPlayers(players, playerQuery.trim().toLowerCase()),
    [players, playerQuery],
  );

  return (
    <>
      <FormField
        control={control}
        name="teeId"
        render={({ field }) => {
          const disabled = !hasCourse || tees.length === 0;

          return (
            <FormItem>
              <FormLabel>Tees</FormLabel>
              <FormControl>
                <select
                  className={selectClass}
                  disabled={disabled || teesLocked}
                  value={field.value === 0 ? "" : String(field.value)}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  name={field.name}
                  onChange={(e) =>
                    field.onChange(
                      e.target.value === "" ? 0 : Number(e.target.value),
                    )
                  }
                >
                  <option value="">
                    {hasCourse
                      ? tees.length === 0
                        ? "No tees configured for this course"
                        : "Select a tee..."
                      : "Select a course first"}
                  </option>
                  {tees.map((tee) => (
                    <option key={tee.id} value={tee.id}>
                      {tee.totalYards != null
                        ? `${tee.name} - ${tee.totalYards.toLocaleString()} yds`
                        : tee.name}
                    </option>
                  ))}
                </select>
              </FormControl>
              <FormMessage />
            </FormItem>
          );
        }}
      />

      <FormField
        control={control}
        name="playerIds"
        render={() => (
          <FormItem>
            <div className="flex items-center justify-between gap-3">
              <FormLabel>Players</FormLabel>
              <span className="text-sm text-muted-foreground">
                {selectedPlayerIds.length}/{requiredPlayerCount}
              </span>
            </div>
            <SearchInput
              placeholder="Search players..."
              value={playerQuery}
              onValueChange={onPlayerQueryChange}
            />
            <div className="flex max-h-56 flex-col gap-2 overflow-y-auto px-1 py-1">
              {filteredPlayers.length === 0 ? (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No players match your search.
                </p>
              ) : (
                filteredPlayers.map((player) => {
                  const selected = selectedPlayerIds.includes(player.id);

                  return (
                    <div
                      key={player.id}
                      className={cn(
                        "relative rounded-xl",
                        selected && "ring-2 ring-primary",
                      )}
                    >
                      <PlayerCard
                        player={player}
                        size="sm"
                        onClick={() => onTogglePlayer(player.id)}
                      />
                      {selected ? (
                        <div className="pointer-events-none absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <HugeiconsIcon icon={Tick02Icon} aria-hidden />
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      {showTeamPicker ? (
        <FormField
          control={control}
          name="teamOnePlayerIds"
          render={() => (
            <FormItem>
              <FormLabel>Teams</FormLabel>
              <div className="flex flex-col gap-2">
                {selectedPlayers.length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                    Select 4 players to assign teams.
                  </p>
                ) : (
                  selectedPlayers.map((player) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between gap-2 rounded-md border p-2"
                    >
                      <span className="min-w-0 truncate text-sm font-medium">
                        {displayName(player)}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            teamOnePlayerIds.includes(player.id)
                              ? "default"
                              : "outline"
                          }
                          onClick={() => onSetPlayerTeam(player.id, 1)}
                        >
                          Team A
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            teamTwoPlayerIds.includes(player.id)
                              ? "default"
                              : "outline"
                          }
                          onClick={() => onSetPlayerTeam(player.id, 2)}
                        >
                          Team B
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
    </>
  );
}

function filterPlayers(players: MatchPlayerOption[], query: string) {
  if (!query) return players;

  return players.filter((player) => {
    const haystack = [
      displayName(player),
      player.username ?? "",
      player.firstName ?? "",
      player.lastName ?? "",
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  });
}
