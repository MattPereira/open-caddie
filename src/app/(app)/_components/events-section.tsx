import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { HomeEvent } from "../_lib/home-events";
import { capitalized, friendlyDate } from "../_lib/home-text";
import { HomeRows, HomeSection } from "./home-section";

export function EventsSection({
  title,
  href,
  events,
  today,
  emptyMessage,
  action,
}: {
  title: string;
  href: string;
  events: HomeEvent[];
  today: string;
  emptyMessage: string;
  action?: ReactNode;
}) {
  return (
    <HomeSection title={title} href={href} action={action}>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      ) : (
        <HomeRows>
          {events.map((event) => (
            <EventRow key={event.key} event={event} today={today} />
          ))}
        </HomeRows>
      )}
    </HomeSection>
  );
}

function EventRow({ event, today }: { event: HomeEvent; today: string }) {
  return (
    <Link
      href={event.href}
      className="flex items-center gap-3 p-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
        {event.courseImgUrl ? (
          <Image
            src={event.courseImgUrl}
            alt=""
            fill
            sizes="128px"
            className="object-cover"
          />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{event.title}</span>
          {event.isLive ? (
            <Badge>Live, thru {event.thru}</Badge>
          ) : event.isPlaying ? (
            <Badge variant="secondary">You</Badge>
          ) : null}
        </span>
        <span className="truncate text-sm">{event.detail}</span>
        <span className="truncate text-sm text-muted-foreground">
          {capitalized(friendlyDate(event.date, today))}, {event.courseName}
        </span>
      </span>
      {event.viewerStrokes != null ? (
        <span className="shrink-0 text-xl font-semibold tabular-nums">
          <span className="sr-only">Your strokes </span>
          {event.viewerStrokes}
        </span>
      ) : null}
    </Link>
  );
}
