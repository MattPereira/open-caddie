import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
import { getClubByHandle } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { EditClubForm } from "./_components/edit-club-form";

type EditClubPageProps = {
  params: Promise<{ handle: string }>;
};

export const metadata: Metadata = { title: "Edit Club" };

export default async function EditClubPage({ params }: EditClubPageProps) {
  const { handle } = await params;
  const [club, player] = await Promise.all([
    getClubByHandle(decodeURIComponent(handle)),
    getCurrentPlayer(),
  ]);

  if (!club) notFound();
  if (!player?.platformAdmin) redirect(`/clubs/${club.handle}`);

  return (
    <PageContent>
      <PageHeading icon={appPageIcons.clubs}>Edit Club</PageHeading>
      <EditClubForm club={club} />
    </PageContent>
  );
}
