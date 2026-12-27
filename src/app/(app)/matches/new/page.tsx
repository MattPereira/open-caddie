import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { courseChoices } from "@/components/features/courses/course-choices";
import { EventNeeds } from "@/components/features/events/event-needs";
import { appPageIcons } from "@/components/layout/app-nav-items";
import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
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
    <PageContent>
      <PageHeading icon={appPageIcons.matches}>Create Match</PageHeading>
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
        />
      )}
    </PageContent>
  );
}
