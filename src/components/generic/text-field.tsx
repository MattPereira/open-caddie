import type { ComponentProps, ReactNode } from "react";
import {
  useFormContext,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export function TextField<Values extends FieldValues>({
  name,
  label,
  description,
  ...input
}: Omit<
  ComponentProps<typeof Input>,
  "name" | "value" | "onChange" | "onBlur" | "ref" | "size"
> & {
  name: FieldPath<Values>;
  label: string;
  description?: ReactNode;
}) {
  const { control } = useFormContext<Values>();

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-base">{label}</FormLabel>
          <FormControl>
            <Input {...input} {...field} size="xl" />
          </FormControl>
          {description ? (
            <FormDescription>{description}</FormDescription>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
