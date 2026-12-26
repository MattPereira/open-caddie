import type { Metadata } from "next";

import { appPageIcons } from "@/components/layout/app-nav-items";
import { ListPageHeading } from "@/components/layout/list-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getAllCourses } from "@/modules/courses/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { CoursesBrowser } from "./_components/courses-browser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Courses",
};

export default async function CoursesPage() {
  const [courses, currentPlayer] = await Promise.all([
    getAllCourses(),
    getCurrentPlayer(),
  ]);

  return (
    <PageContent>
      <ListPageHeading
        icon={appPageIcons.courses}
        description="Select a course to see player records"
        create={
          currentPlayer?.platformAdmin
            ? { label: "New Course", href: "/courses/new" }
            : null
        }
      >
        Courses
      </ListPageHeading>
      <CoursesBrowser courses={courses} />
    </PageContent>
  );
}
