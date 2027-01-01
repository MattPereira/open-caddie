"use client";

import { Fragment, useEffect, useRef } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { groupIntoWeekends } from "@/modules/availability";
import type { AvailabilityRequestView } from "@/modules/availability/server";

export type RequestDay = AvailabilityRequestView["days"][number];
export type GridRequest = Omit<AvailabilityRequestView, "askedPlayers">;

export const HOME = { href: "/", label: "Go to Home" };

export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t bg-background px-4 py-3 sm:-mx-px sm:px-px">
      {children}
    </div>
  );
}

export function LeaveButton({
  href,
  label,
  takesFocus = false,
}: {
  href: string;
  label: string;
  takesFocus?: boolean;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);

  return (
    <Button asChild size="2xl">
      <Link ref={ref} href={href}>
        {label}
      </Link>
    </Button>
  );
}

export function HomeBar() {
  return (
    <BottomBar>
      <LeaveButton {...HOME} />
    </BottomBar>
  );
}

export function Weekends<Day extends { day: string }>({
  days,
  header,
  children,
}: {
  days: Day[];
  header?: (weekday: string, column: string[]) => React.ReactNode;
  children: (day: Day) => React.ReactNode;
}) {
  const weekends = groupIntoWeekends(days);
  const columns = [
    { weekday: "Saturday", days: weekends.map((w) => w.saturday) },
    { weekday: "Sunday", days: weekends.map((w) => w.sunday) },
  ].map((column) => ({
    weekday: column.weekday,
    days: column.days.flatMap((day) => (day ? [day.day] : [])),
  }));

  return (
    <div className="grid grid-cols-2 gap-2">
      {columns.map((column) => (
        <Fragment key={column.weekday}>
          {header && column.days.length > 0 ? (
            header(column.weekday, column.days)
          ) : (
            <WeekdayName>{column.weekday}</WeekdayName>
          )}
        </Fragment>
      ))}
      {weekends.map(({ starts, saturday, sunday }) => (
        <Fragment key={starts}>
          {saturday ? children(saturday) : <span />}
          {sunday ? children(sunday) : <span />}
        </Fragment>
      ))}
    </div>
  );
}

function WeekdayName({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex items-center justify-center rounded-lg bg-muted py-1.5 text-base font-medium text-muted-foreground">
      {children}
    </span>
  );
}

export function DayTile({
  day,
  count,
  isPicked,
  playerLabel,
  disabled,
  onClick,
}: {
  day: string;
  count: number;
  isPicked: boolean;
  playerLabel: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${formatDate(day, "weekdayMonthDay")}, ${count} can play${isPicked ? `, including ${playerLabel}` : ""}`}
      aria-pressed={isPicked}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        isPicked
          ? "border-transparent bg-primary text-primary-foreground"
          : "border-border dark:border-input dark:bg-input/30",
      )}
    >
      <span className="text-2xl font-semibold">
        {formatDate(day, "monthDay")}
      </span>
      <span className={cn("text-base", !isPicked && "opacity-80")}>
        {playersText(count)}
      </span>
    </button>
  );
}

export function playersText(count: number) {
  return `${count} ${count === 1 ? "player" : "players"}`;
}
