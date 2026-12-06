import { required } from "@/lib/required";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { courseScorecardImports } from "@/db/schema";
import { isPlatformAdmin } from "@/modules/players/server";
import {
  IMPORT_LIFETIME_MS,
  defaultTeeResolutions,
  holeIdFor,
  isHoleCorrection,
  isPlaceholderTee,
  isTeeCorrection,
  promptIdForTee,
  readDocument,
  teeIdFor,
  toView,
  warningIdFor,
  type ContinueCourseScorecardImportInput,
  type ImportDocument,
  type ImportOutcome,
  type ScorecardImportDependencies,
} from "./document";
import type { ImportLifecycle } from "./lifecycle";

export function createContinueImport(
  deps: ScorecardImportDependencies,
  now: () => Date,
  {
    cancellationUpdate,
    publishCourse,
    expireIfInactive,
    cleanupExpiredAndStagedImages,
    currentOutcome,
    revisionConflict,
  }: ImportLifecycle,
) {
  return async function continueImport(
    input: ContinueCourseScorecardImportInput,
  ): Promise<ImportOutcome> {
    if (!(await isPlatformAdmin(input.actorId)))
      return { outcome: "rejected", reason: "forbidden" };
    await cleanupExpiredAndStagedImages();
    const [row] = await db
      .select()
      .from(courseScorecardImports)
      .where(eq(courseScorecardImports.id, input.importId))
      .limit(1);
    if (!row)
      return { outcome: "rejected", reason: "missing_or_expired_import" };
    if (row.status === "stale")
      return { outcome: "stale", import: toView(row) };
    if (row.status !== "paused" || !row.expiresAt)
      return {
        outcome: "rejected",
        reason: "revision_conflict",
        import: toView(row),
      };
    if (await expireIfInactive(row))
      return { outcome: "rejected", reason: "missing_or_expired_import" };
    if (row.revision !== input.expectedRevision)
      return {
        outcome: "rejected",
        reason: "revision_conflict",
        import: toView(row),
      };
    const document = readDocument(row.document);
    if (input.intent.kind === "cancel") {
      const cancellation = cancellationUpdate(
        document,
        input.actorId,
        [row.stagedScorecardImageHandle, row.stagedCourseImageHandle],
        row.stagedImageDeletionHandles ?? [],
      );
      const result = await db
        .update(courseScorecardImports)
        .set({
          status: "cancelled",
          ...cancellation,
          revision: row.revision + 1,
          expiresAt: null,
          updatedAt: now(),
          lastEditedByPlayerId: input.actorId,
        })
        .where(
          and(
            eq(courseScorecardImports.id, row.id),
            eq(courseScorecardImports.status, "paused"),
            eq(courseScorecardImports.revision, row.revision),
          ),
        )
        .returning();
      if (!result[0]) return revisionConflict(row.id);
      await cleanupExpiredAndStagedImages();
      return {
        outcome: "cancelled",
        import: toView({
          ...row,
          status: "cancelled",
          document: cancellation.document,
          revision: row.revision + 1,
          expiresAt: null,
        }),
      };
    }
    if (input.intent.kind === "retry_parsing") {
      if (!document.parseFailed)
        return { outcome: "rejected", reason: "invalid_resolution" };
      try {
        const parsed = await deps.parseScorecardImage(
          row.stagedScorecardImageHandle,
        );
        const retried: ImportDocument = {
          ...document,
          tees: parsed.scorecard.tees.map(
            ({ name, color, rating, slope, yardages }) => ({
              name,
              color,
              rating,
              slope,
              yardages,
            }),
          ),
          holes: parsed.scorecard.holes,
          warnings: parsed.warnings,
          parserModel: parsed.parserModel,
          teeResolutions: defaultTeeResolutions(
            document,
            parsed.scorecard.tees,
          ),
          placeholderResolutions: {},
          acknowledgedWarnings: [],
          parseFailed: false,
          audit: [
            ...document.audit,
            {
              event: "retried",
              actorId: input.actorId,
              at: now().toISOString(),
            },
          ],
        };
        const result = await db
          .update(courseScorecardImports)
          .set({
            document: retried,
            revision: row.revision + 1,
            expiresAt: new Date(now().getTime() + IMPORT_LIFETIME_MS),
            updatedAt: now(),
            lastEditedByPlayerId: input.actorId,
          })
          .where(
            and(
              eq(courseScorecardImports.id, row.id),
              eq(courseScorecardImports.status, "paused"),
              eq(courseScorecardImports.revision, row.revision),
            ),
          )
          .returning();
        if (!result[0]) return revisionConflict(row.id);
        if (await publishCourse(result[0])) {
          const [published] = await db
            .select()
            .from(courseScorecardImports)
            .where(eq(courseScorecardImports.id, row.id))
            .limit(1);
          return {
            outcome: "published",
            import: toView(required(published, "published import")),
            handle:
              row.reservedHandle ??
              required(
                readDocument(row.document).handle,
                "existing course handle",
              ),
          };
        }
        return currentOutcome(row.id);
      } catch {
        const failedRetry: ImportDocument = {
          ...document,
          audit: [
            ...document.audit,
            {
              event: "retry_failed",
              actorId: input.actorId,
              at: now().toISOString(),
            },
          ],
        };
        const result = await db
          .update(courseScorecardImports)
          .set({
            document: failedRetry,
            revision: row.revision + 1,
            expiresAt: new Date(now().getTime() + IMPORT_LIFETIME_MS),
            updatedAt: now(),
            lastEditedByPlayerId: input.actorId,
          })
          .where(
            and(
              eq(courseScorecardImports.id, row.id),
              eq(courseScorecardImports.status, "paused"),
              eq(courseScorecardImports.revision, row.revision),
            ),
          )
          .returning();
        if (!result[0]) return revisionConflict(row.id);
        return currentOutcome(row.id);
      }
    }
    if (input.intent.kind === "replace_scorecard_image") {
      if (!document.parseFailed || !input.intent.stagedScorecardImageHandle)
        return { outcome: "rejected", reason: "invalid_resolution" };
      try {
        const parsed = await deps.parseScorecardImage(
          input.intent.stagedScorecardImageHandle,
        );
        const replaced: ImportDocument = {
          ...document,
          tees: parsed.scorecard.tees.map(
            ({ name, color, rating, slope, yardages }) => ({
              name,
              color,
              rating,
              slope,
              yardages,
            }),
          ),
          holes: parsed.scorecard.holes,
          warnings: parsed.warnings,
          parserModel: parsed.parserModel,
          teeResolutions: defaultTeeResolutions(
            document,
            parsed.scorecard.tees,
          ),
          placeholderResolutions: {},
          acknowledgedWarnings: [],
          excludedTeeIndexes: [],
          parseFailed: false,
          audit: [
            ...document.audit,
            {
              event: "replaced_image",
              actorId: input.actorId,
              at: now().toISOString(),
            },
          ],
        };
        const result = await db
          .update(courseScorecardImports)
          .set({
            stagedScorecardImageHandle: input.intent.stagedScorecardImageHandle,
            stagedImageDeletionHandles: [
              ...(row.stagedImageDeletionHandles ?? []),
              row.stagedScorecardImageHandle,
            ],
            document: replaced,
            revision: row.revision + 1,
            expiresAt: new Date(now().getTime() + IMPORT_LIFETIME_MS),
            updatedAt: now(),
            lastEditedByPlayerId: input.actorId,
          })
          .where(
            and(
              eq(courseScorecardImports.id, row.id),
              eq(courseScorecardImports.status, "paused"),
              eq(courseScorecardImports.revision, row.revision),
            ),
          )
          .returning();
        if (!result[0]) return revisionConflict(row.id);
        if (await publishCourse(result[0])) {
          const [published] = await db
            .select()
            .from(courseScorecardImports)
            .where(eq(courseScorecardImports.id, row.id))
            .limit(1);
          return {
            outcome: "published",
            import: toView(required(published, "published import")),
            handle:
              row.reservedHandle ??
              required(
                readDocument(row.document).handle,
                "existing course handle",
              ),
          };
        }
        return currentOutcome(row.id);
      } catch {
        const failedReplacement: ImportDocument = {
          ...document,
          tees: [],
          holes: [],
          warnings: [],
          acknowledgedWarnings: [],
          excludedTeeIndexes: [],
          parseFailed: true,
          audit: [
            ...document.audit,
            {
              event: "replaced_image",
              actorId: input.actorId,
              at: now().toISOString(),
            },
          ],
        };
        const result = await db
          .update(courseScorecardImports)
          .set({
            stagedScorecardImageHandle: input.intent.stagedScorecardImageHandle,
            stagedImageDeletionHandles: [
              ...(row.stagedImageDeletionHandles ?? []),
              row.stagedScorecardImageHandle,
            ],
            document: failedReplacement,
            revision: row.revision + 1,
            expiresAt: new Date(now().getTime() + IMPORT_LIFETIME_MS),
            updatedAt: now(),
            lastEditedByPlayerId: input.actorId,
          })
          .where(
            and(
              eq(courseScorecardImports.id, row.id),
              eq(courseScorecardImports.status, "paused"),
              eq(courseScorecardImports.revision, row.revision),
            ),
          )
          .returning();
        if (!result[0]) return revisionConflict(row.id);
        return currentOutcome(row.id);
      }
    }
    if (document.parseFailed)
      return { outcome: "rejected", reason: "invalid_resolution" };
    const resolution = input.intent;
    const teeCorrections = resolution.corrections?.tees ?? {};
    const holeCorrections = resolution.corrections?.holes ?? {};
    const teeResolutions = resolution.teeResolutions ?? {};
    const placeholderResolutions = resolution.placeholderResolutions ?? {};
    const mergedTeeResolutions = {
      ...document.teeResolutions,
      ...teeResolutions,
    };
    const mergedPlaceholderResolutions = {
      ...document.placeholderResolutions,
      ...placeholderResolutions,
    };
    const allowedTeeIds = new Set(
      document.tees.map((_, index) => teeIdFor(index)),
    );
    const allowedHoleIds = new Set(
      document.holes.map((_, index) => holeIdFor(index)),
    );
    if (
      Object.entries(teeCorrections).some(
        ([id, correction]) =>
          !allowedTeeIds.has(id) || !isTeeCorrection(correction),
      ) ||
      Object.entries(holeCorrections).some(
        ([id, correction]) =>
          !allowedHoleIds.has(id) || !isHoleCorrection(correction),
      ) ||
      Object.entries(teeResolutions).some(
        ([id, value]) =>
          !allowedTeeIds.has(id) ||
          !value ||
          (value.kind !== "new" &&
            (value.kind !== "existing" ||
              !Number.isInteger(value.teeId) ||
              !(document.existingTees ?? []).some(
                (tee) => tee.id === value.teeId,
              ))),
      ) ||
      Object.entries(placeholderResolutions).some(
        ([id, value]) =>
          !(document.existingTees ?? []).some(
            (tee) => tee.id === Number(id) && isPlaceholderTee(tee.name),
          ) ||
          !value ||
          (value.kind !== "keep" &&
            (value.kind !== "map" ||
              !allowedTeeIds.has(value.teeId) ||
              (mergedTeeResolutions[value.teeId] != null &&
                mergedTeeResolutions[value.teeId].kind !== "new") ||
              (resolution.excludeTees ?? []).includes(value.teeId))),
      ) ||
      new Set(
        Object.values(mergedPlaceholderResolutions).flatMap((value) =>
          value.kind === "map" ? [value.teeId] : [],
        ),
      ).size !==
        Object.values(mergedPlaceholderResolutions).filter(
          (value) => value.kind === "map",
        ).length ||
      new Set(
        Object.values(mergedTeeResolutions).flatMap((value) =>
          value.kind === "existing" ? [value.teeId] : [],
        ),
      ).size !==
        Object.values(mergedTeeResolutions).filter(
          (value) => value.kind === "existing",
        ).length ||
      (resolution.excludeTees ?? []).some((id) => !allowedTeeIds.has(id)) ||
      Object.keys(resolution.teeMetadata ?? {}).some(
        (id) =>
          !document.tees.some(
            (tee, index) =>
              promptIdForTee(index) === id &&
              (tee.rating == null || tee.slope == null),
          ),
      ) ||
      (resolution.acknowledgeWarnings ?? []).some(
        (id) =>
          !document.warnings.some((_, index) => warningIdFor(index) === id),
      )
    )
      return { outcome: "rejected", reason: "invalid_resolution" };
    const tees = document.tees.map((tee, index) => {
      const value = resolution.teeMetadata?.[promptIdForTee(index)];
      return {
        ...tee,
        ...teeCorrections[teeIdFor(index)],
        ...(value ? { rating: value.rating, slope: value.slope } : {}),
      };
    });
    const holes = document.holes.map((hole, index) => ({
      ...hole,
      ...holeCorrections[holeIdFor(index)],
    }));
    const hasCorrection =
      Object.keys(teeCorrections).length > 0 ||
      Object.keys(holeCorrections).length > 0 ||
      (resolution.excludeTees?.length ?? 0) > 0;
    const excludedTeeIndexes = [
      ...new Set([
        ...(document.excludedTeeIndexes ?? []),
        ...(resolution.excludeTees ?? []).map((id) =>
          Number(id.slice("tee:".length)),
        ),
      ]),
    ];
    const updated: ImportDocument = {
      ...document,
      tees,
      holes,
      excludedTeeIndexes,
      teeResolutions: mergedTeeResolutions,
      placeholderResolutions: mergedPlaceholderResolutions,
      // A correction can change what a parser warning refers to. Requiring
      // acknowledgement again is conservative and prevents stale approval.
      acknowledgedWarnings: hasCorrection
        ? []
        : [
            ...new Set([
              ...(document.acknowledgedWarnings ?? []),
              ...(resolution.acknowledgeWarnings ?? []),
            ]),
          ],
      audit: [
        ...document.audit,
        {
          event: "resolved",
          actorId: input.actorId,
          at: now().toISOString(),
          decision: resolution,
        },
      ],
    };
    const expiresAt = new Date(now().getTime() + IMPORT_LIFETIME_MS);
    const result = await db
      .update(courseScorecardImports)
      .set({
        document: updated,
        revision: row.revision + 1,
        expiresAt,
        updatedAt: now(),
        lastEditedByPlayerId: input.actorId,
      })
      .where(
        and(
          eq(courseScorecardImports.id, row.id),
          eq(courseScorecardImports.status, "paused"),
          eq(courseScorecardImports.revision, row.revision),
        ),
      )
      .returning();
    if (!result[0]) return revisionConflict(row.id);
    const updatedRow = result[0];
    if (await publishCourse(updatedRow)) {
      const [published] = await db
        .select()
        .from(courseScorecardImports)
        .where(eq(courseScorecardImports.id, row.id))
        .limit(1);
      return {
        outcome: "published",
        import: toView(required(published, "published import")),
        handle:
          row.reservedHandle ??
          required(readDocument(row.document).handle, "existing course handle"),
      };
    }
    return currentOutcome(row.id);
  };
}
