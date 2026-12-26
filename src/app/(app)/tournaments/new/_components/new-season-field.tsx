import { useFormContext, useWatch } from "react-hook-form";

import { NativeSelect } from "@/components/generic/native-select";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { ClubOption } from "../../_components/tournament-fields";
import type { TournamentFormValues } from "../../schema";

export function NewSeasonField({ clubs }: { clubs: ClubOption[] }) {
  const { control } = useFormContext<TournamentFormValues>();
  const clubHandle = useWatch({ control, name: "clubHandle" });
  const club = clubs.find(({ handle }) => handle === clubHandle);
  const current = club?.seasons.find(({ id }) => id === club.currentSeasonId);
  const nextNumber = (current?.number ?? 0) + 1;

  return (
    <FormField
      control={control}
      name="startNextSeason"
      render={({ field: { value, onChange, ...field } }) => (
        <FormItem>
          <FormLabel className="text-base">Season</FormLabel>
          <FormControl>
            <NativeSelect
              {...field}
              disabled={!club}
              value={value ? "next" : "current"}
              onChange={(event) => onChange(event.target.value === "next")}
            >
              {!club ? (
                <option value="current">Choose a Club first</option>
              ) : current ? (
                <>
                  <option value="current">
                    Season {current.number} (Current)
                  </option>
                  <option value="next">Start Season {nextNumber}</option>
                </>
              ) : (
                <option value="current">Start Season {nextNumber}</option>
              )}
            </NativeSelect>
          </FormControl>
          {club && (value || !current) ? (
            <FormDescription>
              Season {nextNumber} becomes the Current Season when you create
              this Tournament.
            </FormDescription>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
