import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDate, fromIsoDate, toIsoDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function DateField() {
  const { control } = useFormContext<{ date: string }>();
  const [open, setOpen] = useState(false);

  return (
    <FormField
      control={control}
      name="date"
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-base">Date</FormLabel>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  ref={field.ref}
                  type="button"
                  variant="outline"
                  size="xl"
                  className={cn(
                    "w-full justify-start font-normal",
                    !field.value && "text-muted-foreground",
                  )}
                >
                  <HugeiconsIcon
                    icon={Calendar01Icon}
                    data-icon="inline-start"
                  />
                  {field.value
                    ? formatDate(field.value, "standard")
                    : "Choose a date"}
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={fromIsoDate(field.value)}
                defaultMonth={fromIsoDate(field.value)}
                onSelect={(date) => {
                  if (date) field.onChange(toIsoDate(date));
                  setOpen(false);
                }}
                captionLayout="dropdown"
              />
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
