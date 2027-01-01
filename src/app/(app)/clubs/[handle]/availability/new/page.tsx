import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { upcomingWeekendDays } from "@/modules/availability";
import { getClubByHandle } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { NewRequest } from "./_components/new-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Ask for Availability" };

export default async function NewAvailabilityRequestPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const [club, player, today] = await Promise.all([
    getClubByHandle(decodeURIComponent(handle)),
    getCurrentPlayer(),
    getPlayerToday(),
  ]);
  if (!club) notFound();

  const clubPath = `/clubs/${club.handle}`;
  if (!player?.platformAdmin) redirect(clubPath);

  return (
    <PageContent className="max-w-xl text-lg">
      <NewRequest
        club={{ id: club.id, name: club.name, path: clubPath }}
        prefilledDays={upcomingWeekendDays(today)}
        today={toIsoDate(today)}
      />
    </PageContent>
  );
}
