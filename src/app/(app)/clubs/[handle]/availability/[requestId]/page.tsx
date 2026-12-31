import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageContent } from "@/components/layout/page-content";
import { getPlayerToday } from "@/lib/dates/server";
import { getAvailabilityRequest } from "@/modules/availability/server";
import { getClubByHandle } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { AvailabilityGrid } from "./_components/availability-grid";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Availability" };

export default async function AvailabilityPage({
  params,
}: {
  params: Promise<{ handle: string; requestId: string }>;
}) {
  const { handle, requestId: segment } = await params;
  const requestId = Number(segment);
  if (!Number.isInteger(requestId) || requestId <= 0) notFound();

  const [club, player, today] = await Promise.all([
    getClubByHandle(decodeURIComponent(handle)),
    getCurrentPlayer(),
    getPlayerToday(),
  ]);
  if (!club) notFound();

  const request = await getAvailabilityRequest(requestId, {
    clubId: club.id,
    viewerId: player?.id ?? null,
    today,
  });
  if (!request) notFound();

  return (
    <PageContent className="max-w-xl text-lg">
      {request.days.length > 0 ? (
        <AvailabilityGrid
          key={request.id}
          clubName={club.name}
          request={request}
        />
      ) : (
        <>
          <h1 className="text-2xl font-semibold">These days have passed</h1>
          <p>There&apos;s nothing left to answer here.</p>
        </>
      )}
    </PageContent>
  );
}
