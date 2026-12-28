import { and, count, eq, inArray } from "drizzle-orm";

import { db, type Transaction } from "@/db";
import {
  courseHoles,
  courseTees,
  courses,
  rounds,
  teeYardages,
  tournaments,
} from "@/db/schema";
import { pgCode } from "@/lib/pg-errors";
import { requirePlatformAdmin } from "@/modules/players/server";
import { deleteUnusedCourseImage } from "./course-image";
import { EDIT_REFUSALS, readCourseEditor, readEditAccess } from "./edit-access";

export type CourseUpdateInput = {
  id: number;
  handle: string;
  name: string;
  imgUrl: string;
  tees: {
    id?: number;
    name: string;
    color: string;
    rating: string;
    slope: number;
    yardages: (number | "")[];
    sortOrder: number;
  }[];
  holes: { hole: number; par: number; handicap: number }[];
};

export type CourseCreateInput = Omit<CourseUpdateInput, "id" | "tees"> & {
  scorecardImgUrl?: string;
  tees: Omit<CourseUpdateInput["tees"][number], "id">[];
};

export type CourseCreateResult =
  | { ok: true; id: number; handle: string }
  | { ok: false; error: string };

export type CourseUpdateResult =
  | { ok: true; handle: string; renamed: boolean }
  | { ok: false; error: string };

export type CourseDeleteResult = { ok: true } | { ok: false; error: string };

const NAME_TAKEN = {
  ok: false,
  error: "A course or tee with that name already exists.",
} as const;

const TEE_NOT_ON_COURSE = {
  ok: false,
  error: "A tee you're saving is no longer on this course. Reload the page.",
} as const;

/** @internal See `server.ts`. */
export async function createCourse(
  actingPlayerId: string,
  values: CourseCreateInput,
): Promise<CourseCreateResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can add courses.",
  );
  if (!admin.ok) return admin;

  const { handle, name, imgUrl, tees, holes } = values;
  let id: number;
  try {
    id = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(courses)
        .values({
          handle,
          name,
          imgUrl: emptyToNull(imgUrl),
          scorecardImgUrl: emptyToNull(values.scorecardImgUrl ?? ""),
        })
        .returning({ id: courses.id });
      await writeTeesAndHoles(tx, created.id, tees, holes);
      return created.id;
    });
  } catch (e) {
    if (pgCode(e) === "23505") return NAME_TAKEN;
    throw e;
  }

  return { ok: true, id, handle };
}

export async function updateCourse(
  actingPlayerId: string,
  values: CourseUpdateInput,
): Promise<CourseUpdateResult> {
  const { id, handle, name, imgUrl, tees, holes } = values;
  const editor = await readCourseEditor(actingPlayerId);
  const newImgUrl = emptyToNull(imgUrl);

  let current: { handle: string; imgUrl: string | null };
  try {
    const outcome = await db.transaction(async (tx) => {
      const [course] = await tx
        .select({
          id: courses.id,
          handle: courses.handle,
          imgUrl: courses.imgUrl,
          createdByPlayerId: courses.createdByPlayerId,
        })
        .from(courses)
        .where(eq(courses.id, id))
        .for("update");
      if (!course) return { ok: false, error: "Course not found." } as const;

      const access = await readEditAccess(tx, editor, course);
      if (access !== "allowed") return EDIT_REFUSALS[access];

      const existingTees = await tx
        .select({ id: courseTees.id, name: courseTees.name })
        .from(courseTees)
        .where(eq(courseTees.courseId, id));
      const submittedTeeIds = new Set(
        tees.map((tee) => tee.id).filter((teeId) => teeId != null),
      );
      const ownTeeIds = new Set(existingTees.map((tee) => tee.id));
      if (!submittedTeeIds.isSubsetOf(ownTeeIds)) return TEE_NOT_ON_COURSE;
      const teesToDelete = existingTees.filter(
        (tee) => !submittedTeeIds.has(tee.id),
      );

      const refused = await refuseIfTeesInUse(tx, teesToDelete);
      if (refused) return refused;

      await tx
        .update(courses)
        .set({ handle, name, imgUrl: newImgUrl })
        .where(eq(courses.id, id));

      if (teesToDelete.length > 0) {
        await tx.delete(courseTees).where(
          and(
            eq(courseTees.courseId, id),
            inArray(
              courseTees.id,
              teesToDelete.map((tee) => tee.id),
            ),
          ),
        );
      }

      await writeTeesAndHoles(tx, id, tees, holes);
      return { ok: true, course } as const;
    });
    if (!outcome.ok) return outcome;
    current = outcome.course;
  } catch (e) {
    if (pgCode(e) === "23505") return NAME_TAKEN;
    throw e;
  }

  if (current.imgUrl !== newImgUrl) {
    await deleteUnusedCourseImage(current.imgUrl);
  }
  const renamed = current.handle !== handle;
  return { ok: true, handle, renamed };
}

export async function deleteCourse(
  actingPlayerId: string,
  id: number,
): Promise<CourseDeleteResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can delete courses.",
  );
  if (!admin.ok) return admin;

  const [{ value: tournamentCount }] = await db
    .select({ value: count() })
    .from(tournaments)
    .where(eq(tournaments.courseId, id));
  if (tournamentCount > 0) {
    return {
      ok: false,
      error: `Cannot delete: course is assigned to ${tournamentCount} tournament(s).`,
    };
  }

  const [{ value: roundCount }] = await db
    .select({ value: count() })
    .from(rounds)
    .where(eq(rounds.courseId, id));
  if (roundCount > 0) {
    return {
      ok: false,
      error: `Cannot delete: course is assigned to ${roundCount} round(s).`,
    };
  }

  const [deleted] = await db
    .delete(courses)
    .where(eq(courses.id, id))
    .returning({
      handle: courses.handle,
      imgUrl: courses.imgUrl,
      scorecardImgUrl: courses.scorecardImgUrl,
    });

  if (deleted) {
    await deleteUnusedCourseImage(deleted.imgUrl);
    await deleteUnusedCourseImage(deleted.scorecardImgUrl);
  }
  return { ok: true };
}

async function refuseIfTeesInUse(
  tx: Transaction,
  tees: { id: number; name: string }[],
): Promise<{ ok: false; error: string } | null> {
  if (tees.length === 0) return null;

  const teeIds = tees.map((tee) => tee.id);
  const tournamentBlockers = await tx
    .select({ teeId: tournaments.teeId, value: count() })
    .from(tournaments)
    .where(inArray(tournaments.teeId, teeIds))
    .groupBy(tournaments.teeId);
  const roundBlockers = await tx
    .select({ teeId: rounds.teeId, value: count() })
    .from(rounds)
    .where(inArray(rounds.teeId, teeIds))
    .groupBy(rounds.teeId);
  if (tournamentBlockers.length === 0 && roundBlockers.length === 0)
    return null;

  const nameById = new Map(tees.map((tee) => [tee.id, tee.name]));
  const messages = [
    ...tournamentBlockers.map(
      (row) =>
        `${nameById.get(row.teeId) ?? "Tee"}: ${row.value} tournament(s)`,
    ),
    ...roundBlockers.map(
      (row) => `${nameById.get(row.teeId) ?? "Tee"}: ${row.value} round(s)`,
    ),
  ];
  return {
    ok: false,
    error: `Cannot remove tees in use — ${messages.join("; ")}`,
  };
}

async function writeTeesAndHoles(
  tx: Transaction,
  courseId: number,
  tees: CourseUpdateInput["tees"],
  holes: CourseUpdateInput["holes"],
) {
  for (const [sortOrder, tee] of tees.entries()) {
    const fields = {
      name: tee.name,
      color: emptyToNull(tee.color),
      rating: tee.rating,
      slope: tee.slope,
      sortOrder,
    };
    let teeId = tee.id;
    if (teeId) {
      await tx
        .update(courseTees)
        .set(fields)
        .where(
          and(eq(courseTees.id, teeId), eq(courseTees.courseId, courseId)),
        );
      await tx.delete(teeYardages).where(eq(teeYardages.teeId, teeId));
    } else {
      const [inserted] = await tx
        .insert(courseTees)
        .values({ courseId, ...fields })
        .returning({ id: courseTees.id });
      teeId = inserted.id;
    }

    const yardages = yardageRows(teeId, tee.yardages);
    if (yardages.length > 0) {
      await tx.insert(teeYardages).values(yardages);
    }
  }

  await tx.delete(courseHoles).where(eq(courseHoles.courseId, courseId));
  await tx.insert(courseHoles).values(
    holes.map((hole) => ({
      courseId,
      hole: hole.hole,
      par: hole.par,
      handicap: hole.handicap,
    })),
  );
}

function yardageRows(
  teeId: number,
  yardages: CourseUpdateInput["tees"][number]["yardages"],
) {
  return yardages.flatMap((yards, index) =>
    typeof yards === "number" ? [{ teeId, hole: index + 1, yards }] : [],
  );
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
