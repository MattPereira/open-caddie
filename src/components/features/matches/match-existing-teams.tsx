import { useFormContext } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { displayName } from "@/modules/players";
import type { MatchFormValues } from "@/app/(app)/matches/schema";
import type { MatchSheetRound } from "./match-sheet";

export function MatchExistingTeams({
  rounds,
  teamOneRoundIds,
  teamTwoRoundIds,
  onSetRoundTeam,
}: {
  rounds: MatchSheetRound[];
  teamOneRoundIds: number[];
  teamTwoRoundIds: number[];
  onSetRoundTeam: (roundId: number, team: 1 | 2) => void;
}) {
  const { control } = useFormContext<MatchFormValues>();

  return (
    <FormField
      control={control}
      name="teamOneRoundIds"
      render={() => (
        <FormItem>
          <FormLabel>Teams</FormLabel>
          <div className="flex flex-col gap-2">
            {rounds.map((round) => (
              <div
                key={round.id}
                className="flex items-center justify-between gap-2 rounded-md border p-2"
              >
                <span className="min-w-0 truncate text-sm font-medium">
                  {displayName(round)}
                </span>
                <div className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      teamOneRoundIds.includes(round.id) ? "default" : "outline"
                    }
                    onClick={() => onSetRoundTeam(round.id, 1)}
                  >
                    Team A
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      teamTwoRoundIds.includes(round.id) ? "default" : "outline"
                    }
                    onClick={() => onSetRoundTeam(round.id, 2)}
                  >
                    Team B
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
