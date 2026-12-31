import type { Metadata } from "next";

import { PageContent } from "@/components/layout/page-content";
import { AskedPlayersPanel } from "./_components/asked-players-panel";
import { AvailabilityGrid } from "./_components/availability-grid";
import { ASKED_PLAYERS_ID, loadRequest } from "./_lib/load-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Availability" };

export default async function AvailabilityPage({
  params,
}: {
  params: Promise<{ handle: string; requestId: string }>;
}) {
  const { club, request, requestPath } = await loadRequest(await params);
  const { askedPlayers, ...gridRequest } = request;

  return (
    <PageContent className="max-w-xl text-lg">
      {request.days.length > 0 ? (
        <AvailabilityGrid
          key={request.id}
          clubName={club.name}
          request={gridRequest}
        >
          {askedPlayers ? (
            <AskedPlayersPanel
              id={ASKED_PLAYERS_ID}
              clubId={club.id}
              requestPath={requestPath}
              players={askedPlayers}
            />
          ) : null}
        </AvailabilityGrid>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">These days have passed</h1>
          <p>There&apos;s nothing left to answer here.</p>
        </>
      )}
    </PageContent>
  );
}
