import { useFormContext, useWatch } from "react-hook-form";

import { OptionSelect } from "@/components/generic/option-select";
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
            <OptionSelect
              {...field}
              disabled={!club}
              placeholder="Choose a Club first"
              value={!club ? "" : value || !current ? "next" : "current"}
              onChange={(season) => onChange(season === "next")}
              options={[
                ...(current
                  ? [
                      {
                        value: "current" as const,
                        label: `Season ${current.number} (Current)`,
                      },
                    ]
                  : []),
                { value: "next", label: `Start Season ${nextNumber}` },
              ]}
            />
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
