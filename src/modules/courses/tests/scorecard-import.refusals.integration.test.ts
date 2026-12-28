import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport } from "../server";
import {
  imports,
  importActors,
  importsParsing,
  parsedTee,
} from "./scorecard-import-fixtures";

describe("Course Scorecard Import refusals", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);
  const missingMetadata = importsParsing({ tees: [parsedTee("Gold")] });

  async function pausedImport() {
    const outcome = await missingMetadata.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Refusals ${crypto.randomUUID()}` },
      stagedScorecardImageHandle: `refusals-${run.tag}`,
    });
    if (outcome.outcome !== "paused") throw new Error(outcome.outcome);
    return outcome.import;
  }

  describe("start", () => {
    it("refuses a missing scorecard image", async () => {
      expect(
        await imports.start({
          actorId: run.actorId,
          target: { kind: "new", name: `No Image ${run.tag}` },
          stagedScorecardImageHandle: "",
        }),
      ).toEqual({ outcome: "rejected", reason: "invalid_input" });
    });

    it("refuses a blank course name", async () => {
      expect(
        await imports.start({
          actorId: run.actorId,
          target: { kind: "new", name: "   " },
          stagedScorecardImageHandle: `blank-${run.tag}`,
        }),
      ).toEqual({ outcome: "rejected", reason: "invalid_input" });
    });

    it("refuses an existing course that doesn't exist", async () => {
      expect(
        await imports.start({
          actorId: run.actorId,
          target: { kind: "existing", courseId: 2_000_000_000 },
          stagedScorecardImageHandle: `missing-${run.tag}`,
        }),
      ).toEqual({ outcome: "rejected", reason: "target_missing" });
    });

    it("trims the new course's name", async () => {
      const name = `Trimmed ${run.tag}`;
      const outcome = await imports.start({
        actorId: run.actorId,
        target: { kind: "new", name: `  ${name}  ` },
        stagedScorecardImageHandle: `trimmed-${run.tag}`,
      });
      expect(outcome).toMatchObject({
        outcome: "published",
        import: { target: { kind: "new", name } },
      });
    });
  });

  describe("cleanup", () => {
    it("refuses a Player who isn't a Platform Admin", async () => {
      const player = await fixtures.player();
      expect(await missingMetadata.cleanup({ actorId: player.id })).toEqual({
        outcome: "rejected",
        reason: "forbidden",
      });
    });
  });

  describe("inspect", () => {
    it("refuses an import that doesn't exist", async () => {
      expect(
        await missingMetadata.inspect({
          actorId: run.actorId,
          importId: crypto.randomUUID(),
        }),
      ).toEqual({ outcome: "rejected", reason: "missing_or_expired_import" });
    });
  });

  describe("continue", () => {
    it("refuses an import that doesn't exist", async () => {
      expect(
        await missingMetadata.continue({
          actorId: run.actorId,
          importId: crypto.randomUUID(),
          expectedRevision: 1,
          intent: { kind: "cancel" },
        }),
      ).toEqual({ outcome: "rejected", reason: "missing_or_expired_import" });
    });

    it("refuses an import that was cancelled since the Player opened it", async () => {
      const { id, revision } = await pausedImport();
      const cancel = () =>
        missingMetadata.continue({
          actorId: run.actorId,
          importId: id,
          expectedRevision: revision,
          intent: { kind: "cancel" },
        });
      expect(await cancel()).toMatchObject({ outcome: "cancelled" });

      expect(await cancel()).toEqual({
        outcome: "rejected",
        reason: "missing_or_expired_import",
      });
    });

    it("refuses an import that expired since the Player opened it", async () => {
      const { id, revision, expiresAt } = await pausedImport();
      const onExpiry = createCourseScorecardImport({
        parseScorecardImage: () => Promise.reject(new Error("unused")),
        now: () => required(expiresAt, "expiry"),
      });

      expect(
        await onExpiry.continue({
          actorId: run.actorId,
          importId: id,
          expectedRevision: revision,
          intent: { kind: "resolve" },
        }),
      ).toEqual({ outcome: "rejected", reason: "missing_or_expired_import" });
    });

    it.each([
      ["cancel", { kind: "cancel" as const }],
      ["retry parsing", { kind: "retry_parsing" as const }],
    ])("refuses to %s a published import, returning it", async (_, intent) => {
      const published = await imports.start({
        actorId: run.actorId,
        target: { kind: "new", name: `Published ${crypto.randomUUID()}` },
        stagedScorecardImageHandle: `published-${run.tag}`,
      });
      if (published.outcome !== "published") throw new Error("not published");
      expect(
        await imports.continue({
          actorId: run.actorId,
          importId: published.import.id,
          expectedRevision: published.import.revision,
          intent,
        }),
      ).toMatchObject({
        outcome: "rejected",
        reason: "revision_conflict",
        import: { id: published.import.id, status: "published" },
      });
    });

    it.each([
      ["retry parsing", { kind: "retry_parsing" as const }],
      [
        "replace the scorecard image",
        {
          kind: "replace_scorecard_image" as const,
          stagedScorecardImageHandle: "replacement",
        },
      ],
    ])("refuses to %s when parsing succeeded", async (_, intent) => {
      const paused = await pausedImport();
      expect(
        await missingMetadata.continue({
          actorId: run.actorId,
          importId: paused.id,
          expectedRevision: paused.revision,
          intent,
        }),
      ).toEqual({ outcome: "rejected", reason: "invalid_resolution" });
    });

    describe("when parsing failed", () => {
      const failingImports = createCourseScorecardImport({
        async parseScorecardImage() {
          throw new Error("unreadable");
        },
      });

      async function failedImport() {
        const outcome = await failingImports.start({
          actorId: run.actorId,
          target: { kind: "new", name: `Unreadable ${crypto.randomUUID()}` },
          stagedScorecardImageHandle: `unreadable-${run.tag}`,
        });
        if (outcome.outcome !== "paused") throw new Error(outcome.outcome);
        return outcome.import;
      }

      it("refuses a resolution", async () => {
        const paused = await failedImport();
        expect(
          await failingImports.continue({
            actorId: run.actorId,
            importId: paused.id,
            expectedRevision: paused.revision,
            intent: { kind: "resolve" },
          }),
        ).toEqual({ outcome: "rejected", reason: "invalid_resolution" });
      });

      it("refuses a replacement without an image", async () => {
        const paused = await failedImport();
        expect(
          await failingImports.continue({
            actorId: run.actorId,
            importId: paused.id,
            expectedRevision: paused.revision,
            intent: {
              kind: "replace_scorecard_image",
              stagedScorecardImageHandle: "",
            },
          }),
        ).toEqual({ outcome: "rejected", reason: "invalid_resolution" });
      });
    });
  });
});
