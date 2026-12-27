import type { Metadata } from "next";

import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { ClubForm } from "../_components/club-form";

export const metadata: Metadata = { title: "Create Club" };

export default function NewClubPage() {
  return (
    <PageContent>
      <CreatePageHeading noun="Club" />
      <ClubForm mode="create" />
    </PageContent>
  );
}
