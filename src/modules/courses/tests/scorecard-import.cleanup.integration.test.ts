import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport } from "../server";
import {
  importActors,
  parsedScorecard,
  parsedTee,
} from "./scorecard-import-fixtures";

describe("Course Scorecard Import cancellation, expiry and image clean-up", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  /**
   * Imports on a fixed clock whose parser fails on handles starting with
   * "bad", and whose blob store fails each handle in `failing` once.
   */
  function trackedImports(failing: "refuse" | "throw" | null = null) {
    const clock = { now: new Date("2026-04-01T00:00:00.000Z") };
    const deleted: unknown[] = [];
    const failed = new Set<string>();
    const scorecardImports = createCourseScorecardImport({
      now: () => clock.now,
      async parseScorecardImage(handle) {
        if (handle.startsWith("bad")) throw new Error("unreadable");
        return parsedScorecard({
          tees: [parsedTee("Blue")],
          warnings: [{ scope: "tee", message: "Blue OUT yards differ" }],
        });
      },
      async deleteStagedImage(handle) {
        deleted.push(handle);
        if (failing && !failed.has(handle)) {
          failed.add(handle);
          if (failing === "throw") throw new Error("blob store down");
          return false;
        }
        return true;
      },
    });
    // Clean-up scans every import in the database, so keep only this test's.
    const ours = () =>
      deleted.filter(
        (handle) => typeof handle !== "string" || handle.includes(run.tag),
      );
    return { scorecardImports, clock, ours };
  }

  it("cancels an import without a course image, clearing its warnings and auditing who cancelled", async () => {
    const { scorecardImports, ours } = trackedImports();
    const scorecard = `cancel-${run.tag}`;
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Cleanup ${run.tag}` },
      stagedScorecardImageHandle: scorecard,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const cancelled = await scorecardImports.continue({
      actorId: run.secondActorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: { kind: "cancel" },
    });
    expect(cancelled).toMatchObject({
      outcome: "cancelled",
      import: { status: "cancelled", revision: paused.import.revision + 1 },
    });
    if (cancelled.outcome !== "cancelled") return;
    expect(cancelled.import.audit?.warnings).toEqual([]);
    expect(cancelled.import.audit?.events).toEqual([
      expect.objectContaining({ event: "started", actorId: run.actorId }),
      expect.objectContaining({
        event: "cancelled",
        actorId: run.secondActorId,
      }),
    ]);
    expect(ours()).toEqual([scorecard]);
    expect(
      await scorecardImports.inspect({
        actorId: run.actorId,
        importId: paused.import.id,
      }),
    ).toMatchObject({ import: { revision: paused.import.revision + 1 } });
  });

  it("on expiry, deletes earlier replaced images too and audits the system as cancelling", async () => {
    const { scorecardImports, clock, ours } = trackedImports();
    const first = `bad-first-${run.tag}`;
    const second = `bad-second-${run.tag}`;
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Expiry ${run.tag}` },
      stagedScorecardImageHandle: first,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const replaced = await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: {
        kind: "replace_scorecard_image",
        stagedScorecardImageHandle: second,
      },
    });
    if (replaced.outcome !== "paused") throw new Error(replaced.outcome);
    expect(ours()).toEqual([]);

    clock.now = required(replaced.import.expiresAt, "expiry");
    expect(await scorecardImports.cleanupSystem()).toEqual({
      outcome: "cleaned",
    });
    expect(ours()).toEqual([first, second]);
    const expired = await scorecardImports.inspect({
      actorId: run.actorId,
      importId: paused.import.id,
    });
    expect(expired.outcome).toBe("cancelled");
    if (expired.outcome !== "cancelled") return;
    expect(expired.import.audit?.events.at(-1)).toMatchObject({
      event: "cancelled",
      actorId: "system",
    });
  });

  it("keeps an image whose deletion threw and deletes it on the next clean-up", async () => {
    const { scorecardImports, ours } = trackedImports("throw");
    const scorecard = `throws-${run.tag}`;
    const paused = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Throws ${run.tag}` },
      stagedScorecardImageHandle: scorecard,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    await scorecardImports.continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: { kind: "cancel" },
    });
    expect(ours()).toEqual([scorecard]);
    await scorecardImports.cleanupSystem();
    expect(ours()).toEqual([scorecard, scorecard]);
    await scorecardImports.cleanupSystem();
    expect(ours()).toEqual([scorecard, scorecard]);
  });

  it("keeps every replaced image whose deletion was refused until it's deleted", async () => {
    const { scorecardImports, ours } = trackedImports("refuse");
    // Only the last replacement parses.
    const handles = ["bad-one", "bad-two", "bad-three", "four"].map(
      (name) => `${name}-${run.tag}`,
    );
    let current = await scorecardImports.start({
      actorId: run.actorId,
      target: { kind: "new", name: `Refused ${run.tag}` },
      stagedScorecardImageHandle: handles[0],
    });
    for (const handle of handles.slice(1)) {
      if (current.outcome !== "paused") throw new Error(current.outcome);
      current = await scorecardImports.continue({
        actorId: run.actorId,
        importId: current.import.id,
        expectedRevision: current.import.revision,
        intent: {
          kind: "replace_scorecard_image",
          stagedScorecardImageHandle: handle,
        },
      });
    }
    // Each clean-up is refused an image once, so each is tried twice.
    const [one, two, three] = handles;
    expect(ours()).toEqual([one, one, two]);
    await scorecardImports.cleanupSystem();
    expect(ours()).toEqual([one, one, two, two, three]);
  });
});
