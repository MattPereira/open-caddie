import type {
  getAllCourses,
  getCoursesWithTees,
} from "@/modules/courses/server";
import type { CourseChoice } from "./course-option";

export function courseChoices(
  courses: Awaited<ReturnType<typeof getAllCourses>>,
  coursesWithTees: Awaited<ReturnType<typeof getCoursesWithTees>>,
): CourseChoice[] {
  const teesByCourse = new Map(
    coursesWithTees.map(({ handle, tees }) => [handle, tees]),
  );
  return courses.map(({ handle, name, rating, slope, imgUrl }) => ({
    handle,
    name,
    rating,
    slope,
    imgUrl,
    tees: teesByCourse.get(handle) ?? [],
  }));
}
