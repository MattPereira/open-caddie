import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getCurrentPlayer } from "@/modules/players/server";
import { NewCourseForm } from "./_components/new-course-form";

export const metadata: Metadata = {
  title: "Create Course",
};

export const dynamic = "force-dynamic";

export default async function NewCoursePage() {
  const player = await getCurrentPlayer();
  if (!player?.platformAdmin) {
    redirect("/courses");
  }

  return (
    <PageContent className="max-w-160">
      <CreatePageHeading noun="Course" />
      <NewCourseForm />
    </PageContent>
  );
}
