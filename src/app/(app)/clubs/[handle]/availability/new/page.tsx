import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { getAvailabilitySendPlan } from "@/modules/availability/server";
import { getClubByHandle } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { SendRequest } from "./_components/send-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Ask for Availability" };

export default async function SendAvailabilityRequestPage({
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
  const plan =
    player && (await getAvailabilitySendPlan(player.id, club.id, today));
  if (!plan) redirect(clubPath);

  return (
    <PageContent className="max-w-xl text-lg">
      <SendRequest
        club={{ id: club.id, name: club.name, path: clubPath }}
        plan={plan}
        today={toIsoDate(today)}
      />
    </PageContent>
  );
}
