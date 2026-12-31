import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PageContent } from "@/components/layout/page-content";
import { Button } from "@/components/ui/button";
import { getPlayerToday } from "@/lib/dates/server";
import { getCurrentAvailabilityRequestId } from "@/modules/availability/server";
import { getClubByHandle } from "@/modules/clubs/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Availability" };

export default async function CurrentAvailabilityPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const club = await getClubByHandle(decodeURIComponent(handle));
  if (!club) notFound();

  const requestId = await getCurrentAvailabilityRequestId(
    club.id,
    await getPlayerToday(),
  );
  if (requestId != null)
    redirect(`/clubs/${club.handle}/availability/${requestId}`);

  return (
    <PageContent className="max-w-xl text-lg">
      <h1 className="text-2xl font-semibold">Nothing to answer right now</h1>
      <p>{club.name} isn&apos;t asking which days you can play.</p>
      <Button asChild variant="outline" size="xl">
        <Link href={`/clubs/${club.handle}`}>See {club.name}</Link>
      </Button>
    </PageContent>
  );
}
