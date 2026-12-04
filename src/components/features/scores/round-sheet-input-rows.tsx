import { useState } from "react";
import type { useForm } from "react-hook-form";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import type { RoundSheetFormValues } from "@/app/(app)/rounds/schema";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

// The Round sheet's per-hole score and Greenie inputs.

export function toNumberInputValue(value: number | "") {
  return value === "" ? "" : value;
}

export function ScoreInputRow({
  control,
  hole,
  index,
}: {
  control: ReturnType<typeof useForm<RoundSheetFormValues>>["control"];
  hole: number;
  index: number;
}) {
  return (
    <div className="grid grid-cols-[4rem_1fr_1fr] items-center gap-2">
      <div className="text-sm font-medium">Hole {hole}</div>

      <FormField
        control={control}
        name={`scores.${index}.strokes`}
        render={({ field }) => (
          <FormItem>
            <FormLabel className="sr-only">Hole {hole} strokes</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={1}
                step={1}
                className="h-10 text-center text-base"
                {...field}
                value={toNumberInputValue(field.value)}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === "" ? "" : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name={`scores.${index}.putts`}
        render={({ field }) => (
          <FormItem>
            <FormLabel className="sr-only">Hole {hole} putts</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0}
                step={1}
                className="h-10 text-center text-base"
                {...field}
                value={toNumberInputValue(field.value)}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === "" ? "" : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}

export function GreenieInputRow({
  form,
  greenie,
  index,
  existing,
}: {
  form: ReturnType<typeof useForm<RoundSheetFormValues>>;
  greenie: RoundSheetFormValues["greenies"][number];
  index: number;
  existing: boolean;
}) {
  const isVisible =
    greenie.action === "upsert" || (existing && greenie.action === "none");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const setAction = (
    action: RoundSheetFormValues["greenies"][number]["action"],
  ) => {
    form.setValue(`greenies.${index}.action`, action, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const clearDistance = () => {
    form.setValue(`greenies.${index}.feet`, "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue(`greenies.${index}.inches`, "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  if (!isVisible) {
    return (
      <div className="mt-5 grid grid-cols-[3.5rem_1fr] items-center gap-2">
        <div className="text-sm font-medium">Hole {greenie.hole}</div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => {
            setConfirmingDelete(false);
            setAction("upsert");
          }}
        >
          <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
          Add greenie
        </Button>
      </div>
    );
  }

  if (confirmingDelete) {
    return (
      <div className="grid grid-cols-[3.5rem_1fr] items-center gap-2">
        <div className="text-sm font-medium">Hole {greenie.hole}</div>
        <div className="flex items-center justify-end gap-1">
          <span className="mr-auto text-xs font-medium whitespace-nowrap">
            Delete?
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmingDelete(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              clearDistance();
              setAction(existing ? "delete" : "none");
              setConfirmingDelete(false);
            }}
          >
            Confirm
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[3.5rem_1fr_1fr_auto] items-start gap-2">
      <div className="pt-7 text-sm font-medium">Hole {greenie.hole}</div>

      <FormField
        control={form.control}
        name={`greenies.${index}.feet`}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Feet</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0}
                step={1}
                className="text-center"
                aria-label={`Hole ${greenie.hole} feet`}
                {...field}
                value={toNumberInputValue(field.value)}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === "" ? "" : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name={`greenies.${index}.inches`}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Inches</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0}
                max={11}
                step={1}
                className="text-center"
                aria-label={`Hole ${greenie.hole} inches`}
                {...field}
                value={toNumberInputValue(field.value)}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === "" ? "" : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="flex items-center gap-1 pt-6.5">
        <Button
          type="button"
          variant="destructive"
          size="icon-sm"
          onClick={() => setConfirmingDelete(true)}
          aria-label={`Delete greenie for hole ${greenie.hole}`}
        >
          <HugeiconsIcon icon={Delete02Icon} aria-hidden />
        </Button>
      </div>
    </div>
  );
}
