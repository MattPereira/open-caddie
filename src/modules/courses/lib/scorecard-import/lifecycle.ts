import { required } from "@/lib/required";
import { and, asc, eq, inArray, lte } from "drizzle-orm";

import { db } from "@/db";
import {
  courseHoles,
  courseScorecardImports,
  courseTees,
  courses,
  teeYardages,
} from "@/db/schema";
import { readCourseEditor, readEditAccess } from "../edit-access";
import {
  promptsFor,
  readDocument,
  teeIdFor,
  toView,
  validNewCourseScorecard,
  type ImportDocument,
  type ImportOutcome,
  type ParsedTee,
} from "./document";

type CourseSnapshotReader = Pick<typeof db, "select">;
export async function existingCourseSnapshot(
  database: CourseSnapshotReader,
  courseId: number,
  lock = false,
) {
  const courseQuery = database
    .select({
      id: courses.id,
      handle: courses.handle,
      name: courses.name,
      imgUrl: courses.imgUrl,
      scorecardImgUrl: courses.scorecardImgUrl,
    })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  const [course] = lock ? await courseQuery.for("update") : await courseQuery;
  if (!course) return undefined;
  const teesQuery = database
    .select({
      id: courseTees.id,
      name: courseTees.name,
      color: courseTees.color,
      rating: courseTees.rating,
      slope: courseTees.slope,
      sortOrder: courseTees.sortOrder,
    })
    .from(courseTees)
    .where(eq(courseTees.courseId, courseId))
    .orderBy(asc(courseTees.sortOrder), asc(courseTees.id));
  const tees = lock ? await teesQuery.for("update") : await teesQuery;
  const yardsQuery = tees.length
    ? database
        .select({
          teeId: teeYardages.teeId,
          hole: teeYardages.hole,
          yards: teeYardages.yards,
        })
        .from(teeYardages)
        .where(
          inArray(
            teeYardages.teeId,
            tees.map((tee) => tee.id),
          ),
        )
        .orderBy(asc(teeYardages.teeId), asc(teeYardages.hole))
    : undefined;
  const yards = yardsQuery
    ? lock
      ? await yardsQuery.for("update")
      : await yardsQuery
    : [];
  const holesQuery = database
    .select({
      hole: courseHoles.hole,
      par: courseHoles.par,
      handicap: courseHoles.handicap,
    })
    .from(courseHoles)
    .where(eq(courseHoles.courseId, courseId))
    .orderBy(asc(courseHoles.hole));
  const holes = lock ? await holesQuery.for("update") : await holesQuery;
  return {
    fingerprint: JSON.stringify({ course, tees, yards, holes }),
    tees,
  };
}

export const EDIT_REFUSAL_REASONS = {
  locked: "course_locked",
  forbidden: "forbidden",
} as const;

type EditRefusalReason =
  (typeof EDIT_REFUSAL_REASONS)[keyof typeof EDIT_REFUSAL_REASONS];

export type ImportLifecycle = ReturnType<typeof createImportLifecycle>;

export function createImportLifecycle(
  now: () => Date,
  deleteStagedImage: (handle: string) => Promise<boolean>,
) {
  function cancellationUpdate(
    document: ImportDocument,
    actorId: string,
    handles: Array<string | null>,
    pendingHandles: string[],
  ) {
    return {
      document: {
        ...document,
        tees: [],
        holes: [],
        warnings: [],
        acknowledgedWarnings: [],
        excludedTeeIndexes: [],
        existingTees: undefined,
        existingCourseFingerprint: undefined,
        teeResolutions: {},
        placeholderResolutions: {},
        parseFailed: false,
        audit: [
          ...document.audit,
          { event: "cancelled" as const, actorId, at: now().toISOString() },
        ],
      } satisfies ImportDocument,
      stagedImageDeletionHandles: [
        ...pendingHandles,
        ...handles.filter((handle): handle is string => Boolean(handle)),
      ],
      stagedScorecardImageHandle: "",
      stagedCourseImageHandle: null,
    };
  }

  async function publishNewCourse(row: {
    id: string;
    reservedHandle: string | null;
    stagedCourseImageHandle: string | null;
    stagedScorecardImageHandle: string;
    createdByPlayerId: string | null;
    document: unknown;
  }) {
    const document = readDocument(row.document);
    if (
      !row.reservedHandle ||
      promptsFor(document).length ||
      !validNewCourseScorecard(document)
    )
      return false;
    return db.transaction(async (tx) => {
      const [lockedImport] = await tx
        .select({ status: courseScorecardImports.status })
        .from(courseScorecardImports)
        .where(eq(courseScorecardImports.id, row.id))
        .for("update");
      if (lockedImport?.status !== "paused") return false;
      const [course] = await tx
        .insert(courses)
        .values({
          handle: required(row.reservedHandle, "reserved handle"),
          name: document.name,
          imgUrl: row.stagedCourseImageHandle,
          scorecardImgUrl: row.stagedScorecardImageHandle,
          createdByPlayerId: row.createdByPlayerId,
        })
        .returning({ id: courses.id });
      const excluded = new Set(document.excludedTeeIndexes ?? []);
      for (const [sortOrder, tee] of document.tees.entries()) {
        if (excluded.has(sortOrder)) continue;
        const [insertedTee] = await tx
          .insert(courseTees)
          .values({
            courseId: course.id,
            name: tee.name.trim(),
            color: tee.color ?? null,
            rating: String(tee.rating),
            slope: required(tee.slope, "tee slope"),
            sortOrder,
          })
          .returning({ id: courseTees.id });
        await tx.insert(teeYardages).values(
          tee.yardages.map((yards, index) => ({
            teeId: insertedTee.id,
            hole: index + 1,
            yards,
          })),
        );
      }
      await tx.insert(courseHoles).values(
        document.holes.map((hole) => ({
          courseId: course.id,
          hole: hole.hole,
          par: hole.par,
          handicap: hole.handicap,
        })),
      );
      await tx
        .update(courseScorecardImports)
        .set({
          status: "published",
          expiresAt: null,
          publishedAt: now(),
          updatedAt: now(),
          document: {
            ...document,
            audit: [
              ...document.audit,
              {
                event: "published",
                actorId: "system",
                at: now().toISOString(),
              },
            ],
          },
        })
        .where(eq(courseScorecardImports.id, row.id));
      return true;
    });
  }

  async function publishExistingCourse(
    row: {
      id: string;
      courseId: number | null;
      stagedScorecardImageHandle: string;
      document: unknown;
    },
    actorId: string,
  ): Promise<boolean | EditRefusalReason> {
    const document = readDocument(row.document);
    if (!row.courseId || !document.existingTees || promptsFor(document).length)
      return false;
    const courseId = row.courseId;
    const existingTees = document.existingTees;
    const editor = await readCourseEditor(actorId);
    const excluded = new Set(document.excludedTeeIndexes ?? []);
    const mappedSources = new Map(
      Object.values(document.placeholderResolutions ?? {})
        .filter(
          (resolution): resolution is { kind: "map"; teeId: string } =>
            resolution.kind === "map",
        )
        .map((resolution) => [resolution.teeId, true]),
    );
    return db.transaction(async (tx) => {
      const [lockedImport] = await tx
        .select({ status: courseScorecardImports.status })
        .from(courseScorecardImports)
        .where(eq(courseScorecardImports.id, row.id))
        .for("update");
      if (lockedImport?.status !== "paused") return false;
      const [lockedCourse] = await tx
        .select({
          id: courses.id,
          createdByPlayerId: courses.createdByPlayerId,
        })
        .from(courses)
        .where(eq(courses.id, courseId))
        .for("update");
      if (!lockedCourse) return false;
      const access = await readEditAccess(tx, editor, lockedCourse);
      if (access !== "allowed") return EDIT_REFUSAL_REASONS[access];
      const current = await existingCourseSnapshot(tx, courseId, true);
      if (
        !current ||
        current.fingerprint !== document.existingCourseFingerprint
      ) {
        await tx
          .update(courseScorecardImports)
          .set({
            status: "stale",
            expiresAt: null,
            updatedAt: now(),
            document: {
              ...document,
              audit: [
                ...document.audit,
                { event: "stale", actorId: "system", at: now().toISOString() },
              ],
            },
          })
          .where(eq(courseScorecardImports.id, row.id));
        return false;
      }
      const protectedTeeIds = [
        ...new Set([
          ...Object.values(document.teeResolutions).flatMap((resolution) =>
            resolution.kind === "existing" ? [resolution.teeId] : [],
          ),
          ...Object.keys(document.placeholderResolutions ?? {}).map(Number),
        ]),
      ];
      if (protectedTeeIds.length) {
        const lockedTees = await tx
          .select({ id: courseTees.id })
          .from(courseTees)
          .where(
            and(
              eq(courseTees.courseId, courseId),
              inArray(courseTees.id, protectedTeeIds),
            ),
          )
          .for("update");
        if (lockedTees.length !== protectedTeeIds.length) return false;
      }
      const updateTee = async (
        teeId: number,
        tee: ParsedTee,
        fallback?: { rating: string; slope: number },
        sortOrder?: number,
      ) => {
        const rating =
          tee.rating ?? (fallback ? Number(fallback.rating) : undefined);
        const slope = tee.slope ?? fallback?.slope;
        if (rating == null || slope == null)
          throw new Error("Tee metadata was not resolved");
        await tx
          .update(courseTees)
          .set({
            name: tee.name.trim(),
            color: tee.color ?? null,
            rating: String(rating),
            slope,
            sortOrder: sortOrder ?? 0,
          })
          .where(eq(courseTees.id, teeId));
        await tx.delete(teeYardages).where(eq(teeYardages.teeId, teeId));
        await tx.insert(teeYardages).values(
          tee.yardages.map((yards, index) => ({
            teeId,
            hole: index + 1,
            yards,
          })),
        );
      };
      for (const [index, tee] of document.tees.entries()) {
        const sourceId = teeIdFor(index);
        if (excluded.has(index) || mappedSources.has(sourceId)) continue;
        const resolution = required(
          document.teeResolutions[sourceId],
          `resolution for ${sourceId}`,
        );
        if (resolution.kind === "existing") {
          const existing = required(
            existingTees.find((candidate) => candidate.id === resolution.teeId),
            `existing Tee ${resolution.teeId}`,
          );
          await updateTee(existing.id, tee, existing, index);
        } else {
          const rating = tee.rating;
          const slope = tee.slope;
          if (rating == null || slope == null)
            throw new Error("Tee metadata was not resolved");
          const [inserted] = await tx
            .insert(courseTees)
            .values({
              courseId,
              name: tee.name.trim(),
              color: tee.color ?? null,
              rating: String(rating),
              slope,
              sortOrder: index,
            })
            .returning({ id: courseTees.id });
          await tx.insert(teeYardages).values(
            tee.yardages.map((yards, hole) => ({
              teeId: inserted.id,
              hole: hole + 1,
              yards,
            })),
          );
        }
      }
      for (const [placeholderId, resolution] of Object.entries(
        document.placeholderResolutions ?? {},
      )) {
        if (resolution.kind !== "map") continue;
        const sourceIndex = Number(resolution.teeId.slice("tee:".length));
        const source = required(
          document.tees[sourceIndex],
          `parsed tee ${sourceIndex}`,
        );
        const placeholder = required(
          existingTees.find((tee) => tee.id === Number(placeholderId)),
          `placeholder Tee ${placeholderId}`,
        );
        await updateTee(placeholder.id, source, placeholder, sourceIndex);
      }
      await tx
        .update(courses)
        .set({ scorecardImgUrl: row.stagedScorecardImageHandle })
        .where(eq(courses.id, courseId));
      await tx
        .update(courseScorecardImports)
        .set({
          status: "published",
          expiresAt: null,
          publishedAt: now(),
          updatedAt: now(),
          document: {
            ...document,
            audit: [
              ...document.audit,
              {
                event: "published",
                actorId: "system",
                at: now().toISOString(),
              },
            ],
          },
        })
        .where(eq(courseScorecardImports.id, row.id));
      return true;
    });
  }

  function publishCourse(
    row: Parameters<typeof publishNewCourse>[0] & {
      targetKind: "new" | "existing";
      courseId: number | null;
    },
    actorId: string,
  ) {
    return row.targetKind === "new"
      ? publishNewCourse(row)
      : publishExistingCourse(row, actorId);
  }

  async function publishIfReady(
    row: Parameters<typeof publishCourse>[0],
    actorId: string,
  ): Promise<ImportOutcome> {
    const published = await publishCourse(row, actorId);
    const current = await currentOutcome(row.id);
    return typeof published === "string"
      ? { outcome: "rejected", reason: published, import: current.import }
      : current;
  }

  async function expireIfInactive(row: {
    id: string;
    status: "paused" | "published" | "stale" | "cancelled";
    expiresAt: Date | null;
    stagedScorecardImageHandle: string;
    stagedCourseImageHandle: string | null;
    stagedImageDeletionHandles: string[];
    document: unknown;
  }) {
    if (row.status !== "paused" || !row.expiresAt || row.expiresAt > now())
      return false;
    const document = readDocument(row.document);
    const cancellation = cancellationUpdate(
      document,
      "system",
      [row.stagedScorecardImageHandle, row.stagedCourseImageHandle],
      row.stagedImageDeletionHandles ?? [],
    );
    await db
      .update(courseScorecardImports)
      .set({
        status: "cancelled",
        ...cancellation,
        expiresAt: null,
        updatedAt: now(),
      })
      .where(
        and(
          eq(courseScorecardImports.id, row.id),
          eq(courseScorecardImports.status, "paused"),
          eq(courseScorecardImports.expiresAt, row.expiresAt),
        ),
      );
    return true;
  }

  async function cleanupExpiredAndStagedImages() {
    const expired = await db
      .select()
      .from(courseScorecardImports)
      .where(
        and(
          eq(courseScorecardImports.status, "paused"),
          lte(courseScorecardImports.expiresAt, now()),
        ),
      );
    for (const row of expired) await expireIfInactive(row);

    const imports = await db.select().from(courseScorecardImports);
    for (const row of imports) {
      const pending = row.stagedImageDeletionHandles ?? [];
      if (!pending.length) continue;
      const remaining: string[] = [];
      for (const handle of pending) {
        try {
          if (!(await deleteStagedImage(handle))) remaining.push(handle);
        } catch {
          remaining.push(handle);
        }
      }
      await db
        .update(courseScorecardImports)
        .set({ stagedImageDeletionHandles: remaining, updatedAt: now() })
        .where(eq(courseScorecardImports.id, row.id));
    }
  }

  async function currentOutcome(importId: string): Promise<ImportOutcome> {
    const [current] = await db
      .select()
      .from(courseScorecardImports)
      .where(eq(courseScorecardImports.id, importId))
      .limit(1);
    if (!current)
      return { outcome: "rejected", reason: "missing_or_expired_import" };
    const view = toView(current);
    if (current.status === "published")
      return {
        outcome: "published",
        import: view,
        handle:
          current.reservedHandle ??
          required(
            readDocument(current.document).handle,
            "existing course handle",
          ),
      };
    if (current.status === "stale") return { outcome: "stale", import: view };
    if (current.status === "cancelled")
      return { outcome: "cancelled", import: view };
    return { outcome: "paused", import: view };
  }

  async function revisionConflict(importId: string): Promise<ImportOutcome> {
    const [current] = await db
      .select()
      .from(courseScorecardImports)
      .where(eq(courseScorecardImports.id, importId))
      .limit(1);
    return {
      outcome: "rejected",
      reason: "revision_conflict",
      ...(current ? { import: toView(current) } : {}),
    };
  }
  return {
    cancellationUpdate,
    publishIfReady,
    expireIfInactive,
    cleanupExpiredAndStagedImages,
    currentOutcome,
    revisionConflict,
  };
}
