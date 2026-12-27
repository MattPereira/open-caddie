import { useFormContext, useWatch } from "react-hook-form";

import { OptionSelect } from "@/components/generic/option-select";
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
            <OptionSelect
              {...field}
              value={String(field.value)}
              placeholder={seasonPlaceholder(club)}
              disabled={!club?.seasons.length}
              options={(club?.seasons ?? []).map(({ id, number }) => ({
                value: String(id),
                label: `Season ${number}${id === club?.currentSeasonId ? " (Current)" : ""}`,
              }))}
              onChange={(seasonId) => field.onChange(Number(seasonId))}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function seasonPlaceholder(club: ClubOption | undefined) {
  if (!club) return "Choose a Club first";
  return club.seasons.length === 0
    ? "This Club has no Seasons yet"
    : "Choose a Season";
}
