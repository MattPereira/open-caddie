import { redirect } from "next/navigation";

import { getSignedInPlayer } from "@/modules/players/server";
import { getAllCourses, getCoursesWithTees } from "@/modules/courses/server";
import { getUpcomingTournamentsForPlayer } from "@/modules/tournaments/server";
import { toIsoDate } from "@/lib/dates";
import { getPlayerToday } from "@/lib/dates/server";
import { RoundSetupForm } from "./_components/round-setup-form";

export default async function NewRoundPage() {
  const player = await getSignedInPlayer();
  if (!player) redirect("/login");

  const today = await getPlayerToday();
  const [courses, coursesWithTees, tournaments] = await Promise.all([
    getAllCourses(),
    getCoursesWithTees(),
    getUpcomingTournamentsForPlayer(player.id, today),
  ]);

  const teesByCourseHandle = new Map(
    coursesWithTees.map((c) => [c.handle, c.tees]),
  );

  return (
    <main className="flex min-h-[calc(100svh-3.5rem)] flex-col items-center justify-center p-5">
      <section className="flex w-full max-w-md flex-1 flex-col justify-center gap-6 sm:flex-none">
        <RoundSetupForm
          defaultDateIso={toIsoDate(today)}
          courses={courses.map((course) => ({
            handle: course.handle,
            name: course.name,
            rating: course.rating,
            slope: course.slope,
            imgUrl: course.imgUrl,
            tees: teesByCourseHandle.get(course.handle) ?? [],
          }))}
          tournaments={tournaments.map((tournament) => ({
            id: tournament.id,
            date: tournament.date,
            season: tournament.season,
            clubName: tournament.clubName,
            courseImgUrl: tournament.courseImgUrl,
            courseHandle: tournament.courseHandle,
            courseName: tournament.courseName,
          }))}
        />
      </section>
    </main>
  );
}
