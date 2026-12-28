import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { ListPageHeading } from "@/components/layout/list-page-heading";
import { PageContent } from "@/components/layout/page-content";
import {
  courseScorecardImporter,
  getAllCourses,
} from "@/modules/courses/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { CoursesBrowser } from "./_components/courses-browser";
import { PausedImports } from "./_components/paused-imports";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Courses",
};

export default async function CoursesPage() {
  const currentPlayer = await getCurrentPlayer();
  const [courses, pausedImports] = await Promise.all([
    getAllCourses(),
    currentPlayer
      ? courseScorecardImporter.getPausedImports(currentPlayer.id)
      : [],
  ]);

  return (
    <PageContent>
      <ListPageHeading
        icon={appPageIcons.courses}
        count={courses.length}
        create={currentPlayer ? { noun: "Course", href: "/courses/new" } : null}
      >
        Courses
      </ListPageHeading>
      <PausedImports imports={pausedImports} />
      <CoursesBrowser courses={courses} />
    </PageContent>
  );
}
