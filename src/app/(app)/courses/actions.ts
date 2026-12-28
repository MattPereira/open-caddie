"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import * as courses from "@/modules/courses/server";
import {
  COURSE_LOCKED_ERROR,
  CourseScorecardImportIdSchema,
  CourseScorecardImportRevisionSchema,
  ReplaceCourseScorecardImportSchema,
  ResolveCourseScorecardImportSchema,
  StartExistingCourseScorecardImportSchema,
} from "@/modules/courses";
import {
  courseScorecardImporter,
  type ImportOutcome,
  type CourseScorecardImportView,
} from "@/modules/courses/server";
import {
  authedAction,
  type AuthedActionRefusal,
} from "@/modules/players/server";
import { CourseCreateInputSchema, CourseUpdateSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export type CourseScorecardImportResult =
  | { outcome: "published"; handle: string }
  | { outcome: "paused"; import: CourseScorecardImportView }
  | { outcome: "stale"; import: CourseScorecardImportView }
  | { outcome: "cancelled" }
  | { outcome: "rejected"; error: string };

function toActionResult(result: ImportOutcome): CourseScorecardImportResult {
  if (result.outcome === "published")
    return { outcome: "published", handle: result.handle };
  if (result.outcome === "paused" || result.outcome === "cancelled")
    return result;
  if (result.outcome === "stale") return result;
  return {
    outcome: "rejected",
    error:
      result.reason === "course_locked" ? COURSE_LOCKED_ERROR : result.reason,
  };
}

function refreshIfProgressed(
  result: ImportOutcome,
): CourseScorecardImportResult {
  if (
    result.outcome === "published" ||
    result.outcome === "paused" ||
    (result.outcome === "rejected" && result.reason === "course_locked")
  )
    refresh();
  return toActionResult(result);
}

function rejectImport({
  reason,
  error,
}: AuthedActionRefusal): CourseScorecardImportResult {
  return {
    outcome: "rejected",
    error: reason === "signed-out" ? "forbidden" : error,
  };
}

const importOptions = { refuse: rejectImport, requireStoredPlayer: true };

export const startCourseScorecardImport = authedAction(
  CourseCreateInputSchema,
  async (actor, values) =>
    refreshIfProgressed(
      await courseScorecardImporter.start({
        actorId: actor.id,
        target: { kind: "new", name: values.name },
        stagedCourseImageHandle: values.imgUrl,
        stagedScorecardImageHandle: values.scorecardImgUrl,
      }),
    ),
  importOptions,
);

export const startExistingCourseScorecardImport = authedAction(
  StartExistingCourseScorecardImportSchema,
  async (actor, input) =>
    refreshIfProgressed(
      await courseScorecardImporter.start({
        actorId: actor.id,
        target: { kind: "existing", courseId: input.courseId },
        stagedScorecardImageHandle: input.stagedScorecardImageHandle,
      }),
    ),
  importOptions,
);

export const cancelCourseScorecardImport = authedAction(
  CourseScorecardImportRevisionSchema,
  async (actor, input) =>
    toActionResult(
      await courseScorecardImporter.continue({
        actorId: actor.id,
        ...input,
        intent: { kind: "cancel" },
      }),
    ),
  importOptions,
);

export const continueCourseScorecardImport = authedAction(
  ResolveCourseScorecardImportSchema,
  async (actor, { importId, expectedRevision, ...resolution }) =>
    refreshIfProgressed(
      await courseScorecardImporter.continue({
        actorId: actor.id,
        importId,
        expectedRevision,
        intent: { kind: "resolve", ...resolution },
      }),
    ),
  importOptions,
);

export const retryCourseScorecardImport = authedAction(
  CourseScorecardImportRevisionSchema,
  async (actor, input) =>
    refreshIfProgressed(
      await courseScorecardImporter.continue({
        actorId: actor.id,
        ...input,
        intent: { kind: "retry_parsing" },
      }),
    ),
  importOptions,
);

export const replaceCourseScorecardImport = authedAction(
  ReplaceCourseScorecardImportSchema,
  async (actor, { importId, expectedRevision, stagedScorecardImageHandle }) =>
    refreshIfProgressed(
      await courseScorecardImporter.continue({
        actorId: actor.id,
        importId,
        expectedRevision,
        intent: { kind: "replace_scorecard_image", stagedScorecardImageHandle },
      }),
    ),
  importOptions,
);

export const inspectCourseScorecardImport = authedAction(
  CourseScorecardImportIdSchema,
  async (actor, importId) =>
    toActionResult(
      await courseScorecardImporter.inspect({ actorId: actor.id, importId }),
    ),
  importOptions,
);

export const updateCourse = authedAction(
  CourseUpdateSchema,
  async (actor, values) =>
    refreshIfOk(await courses.updateCourse(actor.id, values)),
  { requireStoredPlayer: true },
);

export const deleteCourse = authedAction(
  z.number().int().positive(),
  async (actor, id) => refreshIfOk(await courses.deleteCourse(actor.id, id)),
);
