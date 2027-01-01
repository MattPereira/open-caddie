"use client";

import { useState } from "react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { DateCalendar } from "@/components/generic/date-calendar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toIsoDate } from "@/lib/dates";
import { isWeekendDay } from "@/modules/availability";

export function AddDay({
  days,
  today,
  disabled,
  onAdd,
}: {
  days: string[];
  today: string;
  disabled: boolean;
  onAdd: (day: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="xl"
          className="self-start"
          disabled={disabled}
        >
          <HugeiconsIcon icon={Calendar01Icon} data-icon="inline-start" />
          Add a day
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto p-0"
        align="start"
      >
        <DateCalendar
          selected={undefined}
          disabled={(date) => {
            const day = calendarDay(date);
            return !isWeekendDay(day) || day <= today || days.includes(day);
          }}
          onSelect={(date) => {
            if (date) onAdd(calendarDay(date));
            setIsOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function calendarDay(date: Date) {
  return toIsoDate(
    new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())),
  );
}
