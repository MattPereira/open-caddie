import Link from "next/link";

import { Button } from "@/components/ui/button";
import { monthsOf } from "@/modules/availability";
import type { UnansweredAvailabilityRequest } from "@/modules/availability/server";
import { ClubLogo } from "./club-logo";
import { HomeCard } from "./home-card";
import { HomeSection } from "./home-section";

export function AvailabilitySection({
  requests,
}: {
  requests: UnansweredAvailabilityRequest[];
}) {
  if (requests.length === 0) return null;
  return (
    <HomeSection title="Which days can you play?">
      {requests.map((request) => (
        <AvailabilityRequestCard key={request.id} request={request} />
      ))}
    </HomeSection>
  );
}

function AvailabilityRequestCard({
  request: { id, clubHandle, clubName, clubLogo, days },
}: {
  request: UnansweredAvailabilityRequest;
}) {
  const href = `/clubs/${clubHandle}/availability/${id}`;
  return (
    <HomeCard
      href={href}
      hero={
        <div className="grid grid-cols-[5.25rem_1fr] items-center gap-3 p-3">
          <ClubLogo logo={clubLogo} />
          <div className="min-w-0">
            <p className="text-xl font-medium">{clubName}</p>
            <p>Planning a Tournament in {monthsOf(days)}</p>
          </div>
        </div>
      }
      action={
        <Button asChild size="2xl">
          <Link href={href} aria-label={`Choose my days, ${clubName}`}>
            Choose my days
          </Link>
        </Button>
      }
    />
  );
}
