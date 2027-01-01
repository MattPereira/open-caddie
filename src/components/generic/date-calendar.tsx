import { useState } from "react";

import { Calendar } from "@/components/ui/calendar";

export function DateCalendar({
  selected,
  onSelect,
  disabled,
}: {
  selected: Date | undefined;
  onSelect: (date: Date | undefined) => void;
  disabled?: (date: Date) => boolean;
}) {
  const [endMonth] = useState(endOfNextYear);

  return (
    <Calendar
      mode="single"
      selected={selected}
      defaultMonth={selected}
      onSelect={onSelect}
      disabled={disabled}
      captionLayout="dropdown"
      endMonth={endMonth}
      className="[--cell-size:min(--spacing(11),12vw)] md:[--cell-size:--spacing(7)]"
    />
  );
}

function endOfNextYear() {
  return new Date(new Date().getFullYear() + 1, 11);
}
