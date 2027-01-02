import Link from "next/link";

import { Button } from "@/components/ui/button";
import { monthsOf } from "@/modules/availability";
import type { PlayerAvailabilityRequest } from "@/modules/availability/server";
import { HomeCard } from "./home-card";
import { HomeCardHead } from "./home-card-head";
import { HomeSection } from "./home-section";

export function AvailabilitySection({
  requests,
  headingLevel,
}: {
  requests: PlayerAvailabilityRequest[];
  headingLevel: "h1" | "h2";
}) {
  if (requests.length === 0) return null;
  return (
    <HomeSection title="Availability" headingLevel={headingLevel}>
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
        <HomeCardHead logo={clubLogo} title={clubName}>
          <p>
            {hasAnswered
              ? `${canPlayText(canPlayCount)} in ${months}`
              : `Planning a Tournament in ${months}`}
          </p>
        </HomeCardHead>
      }
      action={
        <Button asChild size="2xl" variant="secondary">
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
