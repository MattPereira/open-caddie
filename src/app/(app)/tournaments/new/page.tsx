import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { courseChoices } from "@/components/features/courses/course-choices";
import { EventNeeds } from "@/components/features/events/event-needs";
import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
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
    <PageContent>
      <PageHeading icon={appPageIcons.tournaments}>
        Create Tournament
      </PageHeading>
      {courses.length === 0 ? (
        <EventNeeds event="Tournament" needs="Course" canCreate />
      ) : clubs.length === 0 ? (
        <EventNeeds event="Tournament" needs="Club" canCreate />
      ) : (
        <NewTournamentForm
          clubs={clubs}
          courses={courseChoices(courses, coursesWithTees)}
        />
      )}
    </PageContent>
  );
}
