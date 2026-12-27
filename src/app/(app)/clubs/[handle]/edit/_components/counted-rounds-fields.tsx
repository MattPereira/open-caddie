"use client";

import { useWatch, type Control } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { NumberInput } from "@/components/generic/number-input";
import { Switch } from "@/components/ui/switch";
import type { ClubFormValues } from "../../../schema";

export function CountedRoundsFields({
  control,
}: {
  control: Control<ClubFormValues>;
}) {
  const everyRoundCounts = useWatch({
    control,
    name: "countedRoundLimit.everyRoundCounts",
  });

  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-9 items-center">
        <h3 className="text-base font-semibold">Counted Rounds</h3>
      </div>
      <div className="flex flex-col gap-4 rounded-md border p-4">
        <FormField
          control={control}
          name="countedRoundLimit.everyRoundCounts"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2 space-y-0">
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </FormControl>
              <FormLabel className="text-base font-normal">
                Every Round counts
              </FormLabel>
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="countedRoundLimit.best"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-2 text-base">
                <FormLabel className="text-base font-normal">Best</FormLabel>
                <FormControl>
                  <NumberInput
                    {...field}
                    size="xl"
                    className="w-20"
                    inputMode="numeric"
                    disabled={everyRoundCounts}
                  />
                </FormControl>
                <span className={everyRoundCounts ? "opacity-50" : undefined}>
                  Rounds count
                </span>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <p className="text-sm text-muted-foreground">
          Changing this rescores every Season, including past ones.
        </p>
      </div>
    </section>
  );
}
