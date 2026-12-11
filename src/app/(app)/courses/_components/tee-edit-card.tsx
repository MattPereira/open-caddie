import type { Control } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { CourseFormValues } from "../schema";
import { toNumberInputValue } from "./course-form-values";

type TeeEditCardProps = {
  control: Control<CourseFormValues>;
  index: number;
};

export function TeeEditCard({ control, index }: TeeEditCardProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_4.75rem_4.25rem] items-end gap-3 rounded-md border p-3">
      <FormField
        control={control}
        name={`tees.${index}.name`}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Tee name</FormLabel>
            <FormControl>
              <Input {...field} placeholder="Blue" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name={`tees.${index}.rating`}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Rating</FormLabel>
            <FormControl>
              <Input
                {...field}
                type="number"
                inputMode="decimal"
                min="0.1"
                step="0.1"
                className="tabular-nums"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name={`tees.${index}.slope`}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Slope</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={55}
                max={155}
                step={1}
                className="tabular-nums"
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
