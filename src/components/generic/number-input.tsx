"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";

type NumberInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "type"
> & {
  value: number | "" | null | undefined;
  onChange: (value: number | "") => void;
};

export function NumberInput({ value, onChange, ...props }: NumberInputProps) {
  return (
    <Input
      {...props}
      type="number"
      value={value ?? ""}
      onChange={(event) =>
        onChange(event.target.value === "" ? "" : Number(event.target.value))
      }
    />
  );
}
