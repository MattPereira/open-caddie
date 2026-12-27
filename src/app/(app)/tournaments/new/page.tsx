import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { courseChoices } from "@/components/features/courses/course-choices";
import { EventNeeds } from "@/components/features/events/event-needs";
import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { getAllClubsWithSeasons } from "@/modules/clubs/server";
import { getAllCourses, getCoursesWithTees } from "@/modules/courses/server";
import { getCurrentPlayer } from "@/modules/players/server";
import { NewTournamentForm } from "./_components/new-tournament-form";

export const metadata: Metadata = { title: "Create Tournament" };

export default async function NewTournamentPage() {
  const player = await getCurrentPlayer();
  if (!player?.platformAdmin) redirect("/tournaments");

  const [clubs, courses, coursesWithTees] = await Promise.all([
    getAllClubsWithSeasons(),
    getAllCourses(),
    getCoursesWithTees(),
  ]);

  return (
    <PageContent className="max-w-160">
      <CreatePageHeading noun="Tournament" />
      {courses.length === 0 ? (
        <EventNeeds event="Tournament" needs="Course" canCreate />
      ) : clubs.length === 0 ? (
        <EventNeeds event="Tournament" needs="Club" canCreate />
      ) : (
        <NewTournamentForm
          clubs={clubs}
          courses={courseChoices(courses, coursesWithTees)}
          canCreateCourse={player.platformAdmin}
        />
      )}
    </PageContent>
  );
}
