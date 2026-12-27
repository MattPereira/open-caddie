import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getCurrentPlayer } from "@/modules/players/server";
import { NewClubForm } from "./_components/new-club-form";

export const metadata: Metadata = { title: "Create Club" };

export default async function NewClubPage() {
  const player = await getCurrentPlayer();
  if (!player?.platformAdmin) redirect("/clubs");

  return (
    <PageContent className="max-w-160">
      <CreatePageHeading noun="Club" />
      <NewClubForm />
    </PageContent>
  );
}
