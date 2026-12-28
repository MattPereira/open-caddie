import { cache } from "react";
import { and, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import { courses, rounds } from "@/db/schema";
import { hasPlatformAdminRole } from "@/modules/players/server";

export type CourseEditAccess = "allowed" | "locked" | "forbidden";

export const COURSE_LOCKED_ERROR =
  "Another Player has a Round on this Course, so only Platform Admins can edit it now.";

export const EDIT_REFUSALS = {
  locked: { ok: false, error: COURSE_LOCKED_ERROR },
  forbidden: {
    ok: false,
    error: "Only a Course's creator or a Platform Admin can edit it.",
  },
} as const;

export type CourseEditor = { id: string; platformAdmin: boolean };

export async function readCourseEditor(actorId: string): Promise<CourseEditor> {
  return { id: actorId, platformAdmin: await hasPlatformAdminRole(actorId) };
}

export async function readEditAccess(
  database: Pick<typeof db, "select">,
  editor: CourseEditor,
  course: { id: number; createdByPlayerId: string | null },
): Promise<CourseEditAccess> {
  if (editor.platformAdmin) return "allowed";
  if (course.createdByPlayerId !== editor.id) return "forbidden";

  const [anothersRound] = await database
    .select({ id: rounds.id })
    .from(rounds)
    .where(and(eq(rounds.courseId, course.id), ne(rounds.playerId, editor.id)))
    .limit(1);
  return anothersRound ? "locked" : "allowed";
}

export const getCourseEditAccess = cache(
  async (
    actorId: string,
    handle: string,
  ): Promise<CourseEditAccess | "no_course"> => {
    const [course] = await db
      .select({ id: courses.id, createdByPlayerId: courses.createdByPlayerId })
      .from(courses)
      .where(eq(courses.handle, handle))
      .limit(1);
    if (!course) return "no_course";
    return readEditAccess(db, await readCourseEditor(actorId), course);
  },
);
