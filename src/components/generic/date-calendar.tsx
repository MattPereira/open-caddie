import { useState } from "react";

import { Calendar } from "@/components/ui/calendar";

export function DateCalendar({
  selected,
  onSelect,
}: {
  selected: Date | undefined;
  onSelect: (date: Date | undefined) => void;
}) {
  const [endMonth] = useState(endOfNextYear);

  return (
    <Calendar
      mode="single"
      selected={selected}
      defaultMonth={selected}
      onSelect={onSelect}
      captionLayout="dropdown"
      endMonth={endMonth}
    />
  );
}

function endOfNextYear() {
  return new Date(new Date().getFullYear() + 1, 11);
}
