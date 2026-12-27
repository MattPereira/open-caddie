"use client";

import type { ReactNode } from "react";
import {
  useFieldArray,
  type Control,
  type FieldArrayPath,
} from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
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

type Props = {
  control: Control<ClubFormValues>;
};

const numberInputProps = {
  inputMode: "numeric" as const,
  step: 1,
  min: 0,
  size: "xl" as const,
};

function NumberField({
  control,
  name,
  label,
}: {
  control: Control<ClubFormValues>;
  name:
    | "pointRules.participation"
    | "pointRules.pars"
    | "pointRules.birdies"
    | "pointRules.eagles"
    | "pointRules.aces";
  label: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-base">{label}</FormLabel>
          <FormControl>
            <NumberInput {...numberInputProps} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function PositionsSection({
  control,
  name,
  title,
}: {
  control: Control<ClubFormValues>;
  name: "pointRules.strokes.positions" | "pointRules.putts.positions";
  title: string;
}) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: name as unknown as FieldArrayPath<ClubFormValues>,
  });

  return (
    <RulesSection
      title={title}
      action={
        <Button
          type="button"
          size="lg"
          variant="outline"
          onClick={() => append(0 as never)}
        >
          <HugeiconsIcon icon={Add01Icon} size={14} />
          Add
        </Button>
      }
    >
      <RulesCard>
        <div className="flex flex-col gap-2">
          {fields.map((field, index) => (
            <div key={field.id} className="flex items-center gap-2">
              <span className="w-8 shrink-0 text-sm text-muted-foreground">
                #{index + 1}
              </span>
              <FormField
                control={control}
                name={
                  `${name}.${index}` as
                    | `pointRules.strokes.positions.${number}`
                    | `pointRules.putts.positions.${number}`
                }
                render={({ field: f }) => (
                  <FormItem className="flex-1">
                    <FormControl>
                      <NumberInput {...numberInputProps} {...f} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => remove(index)}
                aria-label={`Remove position ${index + 1}`}
              >
                <HugeiconsIcon icon={Delete02Icon} size={16} />
              </Button>
            </div>
          ))}
        </div>
      </RulesCard>
    </RulesSection>
  );
}

function GreeniesSection({ control }: Props) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: "pointRules.greenies.tiers",
  });

  return (
    <RulesSection
      title="Greenie tiers"
      action={
        <Button
          type="button"
          size="lg"
          variant="outline"
          onClick={() => append({ maxFt: 0, pts: 0 })}
        >
          <HugeiconsIcon icon={Add01Icon} size={14} />
          Add tier
        </Button>
      }
    >
      <RulesCard>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Each tier gives its points to a Greenie no farther from the hole
            than its max feet. Turn on &quot;No max&quot; for a tier that takes
            any distance.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className="flex flex-col gap-2 rounded-md border p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-muted-foreground">
                    Tier {index + 1}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => remove(index)}
                    aria-label={`Remove tier ${index + 1}`}
                  >
                    <HugeiconsIcon icon={Delete02Icon} size={16} />
                  </Button>
                </div>
                <FormField
                  control={control}
                  name={`pointRules.greenies.tiers.${index}.maxFt`}
                  render={({ field: f }) => {
                    const noMax = f.value === null;
                    return (
                      <FormItem>
                        <FormLabel className="text-base">Max feet</FormLabel>
                        <div className="flex items-center gap-3">
                          <FormControl>
                            <NumberInput
                              {...numberInputProps}
                              disabled={noMax}
                              value={noMax ? "" : f.value}
                              onChange={f.onChange}
                            />
                          </FormControl>
                          <label className="flex shrink-0 items-center gap-2 text-base">
                            <Switch
                              checked={noMax}
                              onCheckedChange={(checked) =>
                                f.onChange(checked ? null : 0)
                              }
                            />
                            No max
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />
                <FormField
                  control={control}
                  name={`pointRules.greenies.tiers.${index}.pts`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel className="text-base">Points</FormLabel>
                      <FormControl>
                        <NumberInput {...numberInputProps} {...f} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            ))}
          </div>
        </div>
      </RulesCard>
    </RulesSection>
  );
}

function RulesSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h3 className="text-base font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function RulesCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-md border p-4">{children}</div>
  );
}

export function PointRulesFields({ control }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <RulesSection title="Hole scores">
          <RulesCard>
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                control={control}
                name="pointRules.participation"
                label="Participation"
              />
              <NumberField
                control={control}
                name="pointRules.pars"
                label="Pars"
              />
              <NumberField
                control={control}
                name="pointRules.birdies"
                label="Birdies"
              />
              <NumberField
                control={control}
                name="pointRules.eagles"
                label="Eagles"
              />
              <NumberField
                control={control}
                name="pointRules.aces"
                label="Aces"
              />
            </div>
          </RulesCard>
        </RulesSection>

        <PositionsSection
          title="Strokes positions"
          control={control}
          name="pointRules.strokes.positions"
        />

        <PositionsSection
          title="Putts positions"
          control={control}
          name="pointRules.putts.positions"
        />
      </div>
      <GreeniesSection control={control} />
    </div>
  );
}
