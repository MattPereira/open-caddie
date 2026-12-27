import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getCurrentPlayer } from "@/modules/players/server";
import { CourseCreateForm } from "../_components/course-create-form";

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
    <PageContent>
      <CreatePageHeading noun="Course" />
      <CourseCreateForm />
    </PageContent>
  );
}
