import { required } from "@/lib/required";
import { and, desc, eq, gt } from "drizzle-orm";

import { db } from "@/db";
import { courseScorecardImports, courses } from "@/db/schema";
import { handleFromName } from "@/lib/handle";
import { getPlayerById, hasPlatformAdminRole } from "@/modules/players/server";
import { readCourseEditor, readEditAccess } from "../edit-access";
import { canUseImport, usableImportsFilter } from "./access";
import { createContinueImport } from "./continue";
import {
  IMPORT_DOCUMENT_VERSION,
  IMPORT_LIFETIME_MS,
  defaultTeeResolutions,
  readDocument,
  toView,
  type ImportDocument,
  type ImportOutcome,
  type ScorecardImportDependencies,
  type StartCourseScorecardImportInput,
} from "./document";
import {
  EDIT_REFUSAL_REASONS,
  createImportLifecycle,
  existingCourseSnapshot,
} from "./lifecycle";

export type { CourseScorecardImportView, ImportOutcome } from "./document";

export function createCourseScorecardImport(deps: ScorecardImportDependencies) {
  const now = deps.now ?? (() => new Date());
  const deleteStagedImage = deps.deleteStagedImage ?? (async () => true);
  const lifecycle = createImportLifecycle(now, deleteStagedImage);
  const {
    publishIfReady,
    expireIfInactive,
    cleanupExpiredAndStagedImages,
    currentOutcome,
  } = lifecycle;
  const continueImport = createContinueImport(deps, now, lifecycle);

  return {
    async start(
      input: StartCourseScorecardImportInput,
    ): Promise<ImportOutcome> {
      if (!(await getPlayerById(input.actorId)))
        return { outcome: "rejected", reason: "forbidden" };
      await cleanupExpiredAndStagedImages();
      if (!input.stagedScorecardImageHandle)
        return { outcome: "rejected", reason: "invalid_input" };
      const targetCourse =
        input.target.kind === "existing"
          ? (
              await db
                .select({
                  id: courses.id,
                  name: courses.name,
                  handle: courses.handle,
                  createdByPlayerId: courses.createdByPlayerId,
                })
                .from(courses)
                .where(eq(courses.id, input.target.courseId))
                .limit(1)
            )[0]
          : undefined;
      const name =
        input.target.kind === "new"
          ? input.target.name.trim()
          : (targetCourse?.name ?? "");
      const handle =
        input.target.kind === "new"
          ? handleFromName(name)
          : (targetCourse?.handle ?? "");
      if (!name || !handle)
        return {
          outcome: "rejected",
          reason:
            input.target.kind === "existing"
              ? "target_missing"
              : "invalid_input",
        };
      if (targetCourse) {
        const access = await readEditAccess(
          db,
          await readCourseEditor(input.actorId),
          targetCourse,
        );
        if (access !== "allowed")
          return { outcome: "rejected", reason: EDIT_REFUSAL_REASONS[access] };
      }
      if (input.target.kind === "new") {
        const [existingCourse] = await db
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.handle, handle))
          .limit(1);
        if (existingCourse)
          return { outcome: "rejected", reason: "target_exists" };
      }
      const [existing] = await db
        .select()
        .from(courseScorecardImports)
        .where(
          and(
            input.target.kind === "new"
              ? eq(courseScorecardImports.reservedHandle, handle)
              : eq(
                  courseScorecardImports.courseId,
                  required(targetCourse, "target course").id,
                ),
            eq(
              courseScorecardImports.stagedScorecardImageHandle,
              input.stagedScorecardImageHandle,
            ),
          ),
        )
        .limit(1);
      if (existing && existing.status !== "cancelled") {
        if (await expireIfInactive(existing)) return this.start(input);
        if (!(await canUseImport(input.actorId, existing)))
          return { outcome: "rejected", reason: "active_import_conflict" };
        return currentOutcome(existing.id);
      }
      const id = crypto.randomUUID();
      const expiresAt = new Date(now().getTime() + IMPORT_LIFETIME_MS);
      const existingSnapshot = targetCourse
        ? await existingCourseSnapshot(db, targetCourse.id)
        : undefined;
      if (targetCourse && !existingSnapshot)
        return { outcome: "rejected", reason: "target_missing" };
      const initialDocument: ImportDocument = {
        version: IMPORT_DOCUMENT_VERSION,
        name,
        ...(targetCourse && existingSnapshot
          ? {
              courseId: targetCourse.id,
              handle: targetCourse.handle,
              existingTees: existingSnapshot.tees,
              existingCourseFingerprint: existingSnapshot.fingerprint,
            }
          : {}),
        tees: [],
        holes: [],
        warnings: [],
        acknowledgedWarnings: [],
        excludedTeeIndexes: [],
        teeResolutions: {},
        placeholderResolutions: {},
        parseFailed: false,
        audit: [
          { event: "started", actorId: input.actorId, at: now().toISOString() },
        ],
      };
      try {
        await db.insert(courseScorecardImports).values({
          id,
          targetKind: input.target.kind,
          reservedHandle: input.target.kind === "new" ? handle : null,
          courseId: targetCourse?.id ?? null,
          stagedScorecardImageHandle: input.stagedScorecardImageHandle,
          stagedCourseImageHandle: input.stagedCourseImageHandle ?? null,
          status: "paused",
          revision: 0,
          document: initialDocument,
          createdByPlayerId: input.actorId,
          lastEditedByPlayerId: input.actorId,
          expiresAt,
        });
      } catch (error) {
        if (
          (error as { code?: string; cause?: { code?: string } }).code ===
            "23505" ||
          (error as { cause?: { code?: string } }).cause?.code === "23505"
        ) {
          const [identical] = await db
            .select()
            .from(courseScorecardImports)
            .where(
              and(
                input.target.kind === "new"
                  ? eq(courseScorecardImports.reservedHandle, handle)
                  : eq(
                      courseScorecardImports.courseId,
                      required(targetCourse, "target course").id,
                    ),
                eq(
                  courseScorecardImports.stagedScorecardImageHandle,
                  input.stagedScorecardImageHandle,
                ),
              ),
            )
            .limit(1);
          if (
            identical &&
            identical.status !== "cancelled" &&
            (await canUseImport(input.actorId, identical))
          )
            return currentOutcome(identical.id);
          return { outcome: "rejected", reason: "active_import_conflict" };
        }
        throw error;
      }
      try {
        const parsed = await deps.parseScorecardImage(
          input.stagedScorecardImageHandle,
        );
        const tees = parsed.scorecard.tees.map(
          ({ name, color, rating, slope, yardages }) => ({
            name,
            color,
            rating,
            slope,
            yardages,
          }),
        );
        const teeResolutions = defaultTeeResolutions(initialDocument, tees);
        const document: ImportDocument = {
          ...initialDocument,
          tees,
          holes: parsed.scorecard.holes,
          warnings: parsed.warnings,
          parserModel: parsed.parserModel,
          teeResolutions,
        };
        await db
          .update(courseScorecardImports)
          .set({ document, revision: 1, updatedAt: now(), expiresAt })
          .where(eq(courseScorecardImports.id, id));
      } catch {
        await db
          .update(courseScorecardImports)
          .set({
            document: { ...initialDocument, parseFailed: true },
            revision: 1,
            updatedAt: now(),
            expiresAt,
          })
          .where(eq(courseScorecardImports.id, id));
      }
      const [row] = await db
        .select()
        .from(courseScorecardImports)
        .where(eq(courseScorecardImports.id, id))
        .limit(1);
      if (!row)
        throw new Error("Course Scorecard Import disappeared after creation");
      const outcome = await publishIfReady(row, input.actorId);
      return outcome.outcome === "rejected" ? currentOutcome(id) : outcome;
    },

    async getPausedImports(
      actorId: string,
    ): Promise<{ id: string; courseName: string }[]> {
      const rows = await db
        .select({
          id: courseScorecardImports.id,
          document: courseScorecardImports.document,
        })
        .from(courseScorecardImports)
        .where(
          and(
            eq(courseScorecardImports.status, "paused"),
            gt(courseScorecardImports.expiresAt, now()),
            await usableImportsFilter(actorId),
          ),
        )
        .orderBy(desc(courseScorecardImports.createdAt));
      return rows.map(({ id, document }) => ({
        id,
        courseName: readDocument(document).name,
      }));
    },

    async inspect({
      actorId,
      importId,
    }: {
      actorId: string;
      importId: string;
    }): Promise<ImportOutcome> {
      await cleanupExpiredAndStagedImages();
      const [row] = await db
        .select()
        .from(courseScorecardImports)
        .where(eq(courseScorecardImports.id, importId))
        .limit(1);
      if (!row)
        return { outcome: "rejected", reason: "missing_or_expired_import" };
      if (!(await canUseImport(actorId, row)))
        return { outcome: "rejected", reason: "forbidden" };
      if (
        row.status === "published" ||
        row.status === "stale" ||
        row.status === "cancelled"
      )
        return currentOutcome(importId);
      if (!row.expiresAt)
        return { outcome: "rejected", reason: "missing_or_expired_import" };
      if (await expireIfInactive(row))
        return { outcome: "rejected", reason: "missing_or_expired_import" };
      const expiresAt = new Date(now().getTime() + IMPORT_LIFETIME_MS);
      await db
        .update(courseScorecardImports)
        .set({ expiresAt, updatedAt: now() })
        .where(eq(courseScorecardImports.id, importId));
      return { outcome: "paused", import: toView({ ...row, expiresAt }) };
    },

    continue: continueImport,

    async cleanup({ actorId }: { actorId: string }) {
      if (!(await hasPlatformAdminRole(actorId)))
        return { outcome: "rejected" as const, reason: "forbidden" };
      await cleanupExpiredAndStagedImages();
      return { outcome: "cleaned" as const };
    },

    async cleanupSystem() {
      await cleanupExpiredAndStagedImages();
      return { outcome: "cleaned" as const };
    },
  };
}
