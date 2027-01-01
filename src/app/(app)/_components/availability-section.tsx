import Link from "next/link";

import { Button } from "@/components/ui/button";
import { monthsOf } from "@/modules/availability";
import type { PlayerAvailabilityRequest } from "@/modules/availability/server";
import { ClubLogo } from "./club-logo";
import { HomeCard } from "./home-card";
import { HomeSection } from "./home-section";

export function AvailabilitySection({
  requests,
}: {
  requests: PlayerAvailabilityRequest[];
}) {
  if (requests.length === 0) return null;
  return (
    <HomeSection title="Your Availability">
      {requests.map((request) => (
        <AvailabilityRequestCard key={request.id} request={request} />
      ))}
    </HomeSection>
  );
}

function AvailabilityRequestCard({
  request: {
    id,
    clubHandle,
    clubName,
    clubLogo,
    days,
    hasAnswered,
    canPlayCount,
  },
}: {
  request: PlayerAvailabilityRequest;
}) {
  const href = `/clubs/${clubHandle}/availability/${id}`;
  const months = monthsOf(days);
  return (
    <HomeCard
      href={href}
      hero={
        <div className="grid grid-cols-[5.25rem_1fr] items-center gap-3 p-3">
          <ClubLogo logo={clubLogo} />
          <div className="min-w-0">
            <p className="text-xl font-medium">{clubName}</p>
            <p>
              {hasAnswered
                ? `${canPlayText(canPlayCount)} in ${months}`
                : `Planning a Tournament in ${months}`}
            </p>
          </div>
        </div>
      }
      action={
        <Button asChild size="2xl">
          <Link href={href} aria-label={`Update my availability, ${clubName}`}>
            Update my availability
          </Link>
        </Button>
      }
    />
  );
}

function canPlayText(count: number) {
  if (count === 0) return "You can't play any days";
  return `You can play ${count} ${count === 1 ? "day" : "days"}`;
}
