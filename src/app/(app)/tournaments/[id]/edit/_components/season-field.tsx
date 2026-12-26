import { useFormContext, useWatch } from "react-hook-form";

import { NativeSelect } from "@/components/generic/native-select";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { ClubOption } from "../../../_components/tournament-fields";
import type { TournamentFormValues } from "../../../schema";

export function SeasonField({ clubs }: { clubs: ClubOption[] }) {
  const { control } = useFormContext<TournamentFormValues>();
  const clubHandle = useWatch({ control, name: "clubHandle" });
  const club = clubs.find(({ handle }) => handle === clubHandle);

  return (
    <FormField
      control={control}
      name="seasonId"
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-base">Season</FormLabel>
          <FormControl>
            <NativeSelect
              {...field}
              disabled={!club || club.seasons.length === 0}
              onChange={(event) => field.onChange(Number(event.target.value))}
            >
              {club?.seasons.length ? null : (
                <option value="">
                  {club
                    ? "This Club has no Seasons yet"
                    : "Choose a Club first"}
                </option>
              )}
              {club?.seasons.map(({ id, number }) => (
                <option key={id} value={id}>
                  Season {number}
                  {id === club.currentSeasonId ? " (Current)" : ""}
                </option>
              ))}
            </NativeSelect>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
