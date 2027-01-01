import type { Metadata } from "next";

import { PageContent } from "@/components/layout/page-content";
import { AskedPlayersPanel } from "./_components/asked-players-panel";
import { AvailabilityGrid } from "./_components/availability-grid";
import { RequestTabs } from "./_components/request-tabs";
import { loadRequest } from "./_lib/load-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Availability" };

export default async function AvailabilityPage({
  params,
}: {
  params: Promise<{ handle: string; requestId: string }>;
}) {
  const { club, request, requestPath } = await loadRequest(await params);
  const { askedPlayers, ...gridRequest } = request;

  const grid = (
    <AvailabilityGrid
      key={request.id}
      clubName={club.name}
      request={gridRequest}
    />
  );

  return (
    <PageContent className="max-w-xl text-lg">
      {request.days.length === 0 ? (
        <>
          <h1 className="text-2xl font-semibold">These days have passed</h1>
          <p>There&apos;s nothing left to answer here.</p>
        </>
      ) : askedPlayers ? (
        <RequestTabs
          days={grid}
          players={
            <AskedPlayersPanel
              requestPath={requestPath}
              players={askedPlayers}
            />
          }
        />
      ) : (
        grid
      )}
    </PageContent>
  );
}
