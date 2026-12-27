import type { ComponentProps } from "react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function OptionSelect<Value extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  ...triggerProps
}: Omit<
  ComponentProps<typeof SelectTrigger>,
  "value" | "onChange" | "children" | "className" | "size"
> & {
  value: Value | "";
  onChange: (value: Value) => void;
  options: { value: Value; label: string }[];
  placeholder?: string;
}) {
  const chooseIfOffered = (next: string) => {
    const chosen = options.find((option) => option.value === next);
    if (chosen) onChange(chosen.value);
  };

  return (
    <div className="relative">
      <Select value={value} onValueChange={chooseIfOffered} disabled={disabled}>
        <SelectTrigger
          {...triggerProps}
          className="w-full bg-background pr-3 pl-4 text-base data-[size=default]:h-12 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate [&>svg:last-child]:hidden"
        >
          <SelectValue placeholder={placeholder}>
            {options.find((option) => option.value === value)?.label}
          </SelectValue>
          <HugeiconsIcon icon={ArrowDown01Icon} className="size-5" />
        </SelectTrigger>
        <SelectContent
          position="popper"
          align="start"
          collisionPadding={16}
          className="w-(--radix-select-trigger-width)"
        >
          <SelectGroup>
            {options.map(({ value: optionValue, label }) => (
              <SelectItem
                key={optionValue}
                value={optionValue}
                className="min-h-12 pr-9 pl-3 text-base"
              >
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
