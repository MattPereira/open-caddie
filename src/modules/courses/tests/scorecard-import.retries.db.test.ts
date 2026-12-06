import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport } from "../server";
import {
  importActors,
  importsParsing,
  parsedScorecard,
  parsedTee,
} from "./scorecard-import-fixtures";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe("Course Scorecard Import retries and restarts", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  /**
   * Imports on a fixed clock whose parser fails on any handle starting with
   * "bad", until `heal`, and otherwise reads `tee`.
   */
  function clockedImports(tee = parsedTee("Blue", { rating: 71, slope: 125 })) {
    const clock = { now: new Date("2026-03-01T00:00:00.000Z") };
    const deleted: string[] = [];
    let healed = false;
    const scorecardImports = createCourseScorecardImport({
      now: () => clock.now,
      async parseScorecardImage(handle) {
        if (handle.startsWith("bad") && !healed) throw new Error("unreadable");
        return parsedScorecard({ tees: [tee] });
      },
      async deleteStagedImage(handle) {
        deleted.push(handle);
        return true;
      },
    });
    const later = () => {
      clock.now = new Date(clock.now.getTime() + 60_000);
      return clock.now;
    };
    const heal = () => {
      healed = true;
    };
    return { scorecardImports, deleted, later, heal };
  }

  async function failedStart(
    scorecardImports: ReturnType<typeof clockedImports>["scorecardImports"],
  ) {
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Retries ${crypto.randomUUID()}` },
      stagedScorecardImageHandle: `bad-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    return paused.import;
  }

  it("on a failed retry, records it and extends the import a week", async () => {
    const { scorecardImports, later } = clockedImports();
    const paused = await failedStart(scorecardImports);
    const at = later();
    const retried = await scorecardImports.continue({
      actorId: run.secondActorId,
      importId: paused.id,
      expectedRevision: paused.revision,
      intent: { kind: "retry_parsing" },
    });
    expect(retried).toMatchObject({
      outcome: "paused",
      import: {
        revision: paused.revision + 1,
        expiresAt: new Date(at.getTime() + WEEK_MS),
      },
    });
  });

  it("on a retry that still needs answers, pauses a week longer", async () => {
    const { scorecardImports, later, heal } = clockedImports(parsedTee("Blue"));
    const paused = await failedStart(scorecardImports);
    heal();
    const at = later();
    const retried = await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.id,
      expectedRevision: paused.revision,
      intent: { kind: "retry_parsing" },
    });
    expect(retried).toMatchObject({
      outcome: "paused",
      import: {
        revision: paused.revision + 1,
        expiresAt: new Date(at.getTime() + WEEK_MS),
        prompts: expect.arrayContaining([
          expect.objectContaining({ kind: "tee_metadata" }),
        ]),
      },
    });
  });

  it.each([
    ["fails", `bad-again`],
    ["still needs answers", `good`],
  ])(
    "on a replacement that %s, queues the old image for deletion and pauses a week longer",
    async (_, replacement) => {
      const { scorecardImports, deleted, later } = clockedImports(
        parsedTee("Blue"),
      );
      const paused = await failedStart(scorecardImports);
      const at = later();
      const handle = `${replacement}-${run.tag}`;
      const replaced = await scorecardImports.continue({
        actorId: run.actorId,
        importId: paused.id,
        expectedRevision: paused.revision,
        intent: {
          kind: "replace_scorecard_image",
          stagedScorecardImageHandle: handle,
        },
      });
      expect(replaced).toMatchObject({
        outcome: "paused",
        import: {
          revision: paused.revision + 1,
          expiresAt: new Date(at.getTime() + WEEK_MS),
        },
      });
      await scorecardImports.cleanup({ actorId: run.actorId });
      expect(deleted).toContain(`bad-${run.tag}`);
      expect(deleted).not.toContain(handle);
    },
  );

  it("audits every retry and replacement of a published import", async () => {
    const { scorecardImports } = clockedImports();
    const paused = await failedStart(scorecardImports);
    const failedRetry = await scorecardImports.continue({
      actorId: run.secondActorId,
      importId: paused.id,
      expectedRevision: paused.revision,
      intent: { kind: "retry_parsing" },
    });
    if (failedRetry.outcome !== "paused") throw new Error("not paused");
    const failedReplacement = await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.id,
      expectedRevision: failedRetry.import.revision,
      intent: {
        kind: "replace_scorecard_image",
        stagedScorecardImageHandle: `bad-too-${run.tag}`,
      },
    });
    if (failedReplacement.outcome !== "paused") throw new Error("not paused");
    const published = await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.id,
      expectedRevision: failedReplacement.import.revision,
      intent: {
        kind: "replace_scorecard_image",
        stagedScorecardImageHandle: `good-${run.tag}`,
      },
    });
    expect(published).toMatchObject({
      outcome: "published",
      handle: paused.target.handle,
    });
    if (published.outcome !== "published") return;
    expect(
      published.import.audit?.events.map(({ event, actorId }) => [
        event,
        actorId,
      ]),
    ).toEqual([
      ["started", run.actorId],
      ["retry_failed", run.secondActorId],
      ["replaced_image", run.actorId],
      ["replaced_image", run.actorId],
      ["published", "system"],
    ]);
  });

  it("starts afresh after a cancelled import of the same image", async () => {
    const scorecardImports = importsParsing({ tees: [parsedTee("Blue")] });
    const input = {
      actorId: run.actorId,
      target: { kind: "new" as const, name: `Restart ${run.tag}` },
      stagedScorecardImageHandle: `restart-${run.tag}`,
    };
    const first = await scorecardImports.start(input);
    if (first.outcome !== "paused") throw new Error(first.outcome);
    const cancelled = await scorecardImports.continue({
      actorId: run.actorId,
      importId: first.import.id,
      expectedRevision: first.import.revision,
      intent: { kind: "cancel" },
    });
    expect(cancelled).toMatchObject({
      outcome: "cancelled",
      import: { revision: first.import.revision + 1 },
    });

    const second = await scorecardImports.start(input);
    expect(second.outcome).toBe("paused");
    if (second.outcome !== "paused") return;
    expect(second.import.id).not.toBe(first.import.id);
  });

  it("returns a published existing-course import when it's started again", async () => {
    const { course } = await fixtures.course();
    const scorecardImports = importsParsing({
      tees: [parsedTee("Blue", { rating: 71, slope: 125 })],
      holes: [],
    });
    const input = {
      actorId: run.actorId,
      target: { kind: "existing" as const, courseId: course.id },
      stagedScorecardImageHandle: `again-${run.tag}`,
    };
    const first = await scorecardImports.start(input);
    expect(first).toMatchObject({
      outcome: "published",
      handle: course.handle,
    });
    if (first.outcome !== "published") return;

    expect(await scorecardImports.start(input)).toMatchObject({
      outcome: "published",
      handle: course.handle,
      import: { id: first.import.id, status: "published" },
    });
    expect(
      await scorecardImports.inspect({
        actorId: run.actorId,
        importId: first.import.id,
      }),
    ).toMatchObject({ outcome: "published", handle: course.handle });
  });

  it("publishes an existing course on resolution under the course's handle", async () => {
    const { course } = await fixtures.course();
    const scorecardImports = importsParsing({
      tees: [parsedTee("Gold")],
      holes: [],
    });
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: course.id },
      stagedScorecardImageHandle: `resolve-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    expect(
      await scorecardImports.continue({
        actorId: run.actorId,
        importId: paused.import.id,
        expectedRevision: paused.import.revision,
        intent: {
          kind: "resolve",
          teeMetadata: { "tee:0:metadata": { rating: 70, slope: 120 } },
        },
      }),
    ).toMatchObject({ outcome: "published", handle: course.handle });
  });

  it("expires an import at the moment it runs out", async () => {
    const clock = { now: new Date("2026-03-01T00:00:00.000Z") };
    const expiring = createCourseScorecardImport({
      now: () => clock.now,
      async parseScorecardImage() {
        throw new Error("unreadable");
      },
    });
    const paused = await expiring.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Expiring ${run.tag}` },
      stagedScorecardImageHandle: `expiring-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    clock.now = required(paused.import.expiresAt, "expiry");
    expect(
      await expiring.inspect({
        actorId: run.actorId,
        importId: paused.import.id,
      }),
    ).toMatchObject({ outcome: "cancelled" });
  });
});
