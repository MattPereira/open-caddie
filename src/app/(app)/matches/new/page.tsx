import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { courseChoices } from "@/components/features/courses/course-choices";
import { EventNeeds } from "@/components/features/events/event-needs";
import { CreatePageHeading } from "@/components/layout/create-page-heading";
import { PageContent } from "@/components/layout/page-content";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { getAllCourses, getCoursesWithTees } from "@/modules/courses/server";
import {
  getAllPlayers,
  getCurrentPlayer,
  getSignedInPlayer,
} from "@/modules/players/server";
import { NewMatchForm } from "./_components/new-match-form";

export const metadata: Metadata = { title: "Create Match" };

export default async function NewMatchPage() {
  const signedInPlayer = await getSignedInPlayer();
  if (!signedInPlayer) redirect("/login");

  const [today, courses, coursesWithTees, players, currentPlayer] =
    await Promise.all([
      getPlayerToday(),
      getAllCourses(),
      getCoursesWithTees(),
      getAllPlayers(),
      getCurrentPlayer(),
    ]);

  return (
    <PageContent className="max-w-160">
      <CreatePageHeading noun="Match" />
      {courses.length === 0 ? (
        <EventNeeds
          event="Match"
          needs="Course"
          canCreate={currentPlayer?.platformAdmin ?? false}
        />
      ) : (
        <NewMatchForm
          today={toIsoDate(today)}
          viewerId={
            players.find(({ id }) => id === signedInPlayer.id)?.id ?? null
          }
          players={players}
          courses={courseChoices(courses, coursesWithTees)}
          canCreateCourse={currentPlayer?.platformAdmin ?? false}
        />
      )}
    </PageContent>
  );
}
