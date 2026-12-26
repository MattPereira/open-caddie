import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Add01Icon } from "@hugeicons/core-free-icons";

import { PageContent } from "@/components/layout/page-content";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { getAllCourses, getCoursesWithTees } from "@/modules/courses/server";
import {
  getAllPlayers,
  getCurrentPlayer,
  getSignedInPlayer,
} from "@/modules/players/server";
import { NewForm } from "./_components/new-form";

export const metadata: Metadata = { title: "New" };

export default async function NewPage() {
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
  const teesByCourse = new Map(
    coursesWithTees.map(({ handle, tees }) => [handle, tees]),
  );

  return (
    <PageContent>
      <PageHeading icon={Add01Icon}>New</PageHeading>
      {courses.length === 0 ? (
        <NoCourses canAddCourse={currentPlayer?.platformAdmin ?? false} />
      ) : (
        <NewForm
          today={toIsoDate(today)}
          viewerId={
            players.find(({ id }) => id === signedInPlayer.id)?.id ?? null
          }
          players={players}
          courses={courses.map(({ handle, name, rating, slope, imgUrl }) => ({
            handle,
            name,
            rating,
            slope,
            imgUrl,
            tees: teesByCourse.get(handle) ?? [],
          }))}
        />
      )}
    </PageContent>
  );
}

function NoCourses({ canAddCourse }: { canAddCourse: boolean }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-muted-foreground">
        {canAddCourse
          ? "A Match or Round needs a Course, and there are none yet."
          : "A Match or Round needs a Course, and there are none yet. Ask a Platform Admin to add one."}
      </p>
      {canAddCourse ? (
        <Button asChild size="xl">
          <Link href="/courses/new">Add a Course</Link>
        </Button>
      ) : null}
    </div>
  );
}
