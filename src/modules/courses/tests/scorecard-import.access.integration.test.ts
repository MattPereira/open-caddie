import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { deletePlayer } from "@/modules/players/server";
import { createFixtures } from "@/test/fixtures";
import { createCourseScorecardImport, getCourseEditAccess } from "../server";
import {
  imports,
  importsParsing,
  parsedTee,
} from "./scorecard-import-fixtures";

const FORBIDDEN = { outcome: "rejected", reason: "forbidden" };

describe("Course Scorecard Import access", () => {
  const fixtures = createFixtures();
  const needsRating = importsParsing({ tees: [parsedTee("Gold")] });
  let creatorId: string;
  let otherId: string;

  beforeEach(async () => {
    creatorId = (await fixtures.player()).id;
    otherId = (await fixtures.player()).id;
  });

  async function pausedImport(actorId = creatorId) {
    const name = `Access ${crypto.randomUUID()}`;
    const image = `access-${crypto.randomUUID()}`;
    const outcome = await needsRating.start({
      actorId,
      target: { kind: "new", name },
      stagedScorecardImageHandle: image,
    });
    if (outcome.outcome !== "paused") throw new Error(outcome.outcome);
    return { name, image, view: outcome.import };
  }

  function answer(
    actorId: string,
    { id, revision }: { id: string; revision: number },
  ) {
    return needsRating.continue({
      actorId,
      importId: id,
      expectedRevision: revision,
      intent: {
        kind: "resolve",
        teeMetadata: { "tee:0:metadata": { rating: 70, slope: 120 } },
      },
    });
  }

  it("lets a Player create a Course by answering their import's questions", async () => {
    const { view } = await pausedImport();
    expect(
      await needsRating.inspect({ actorId: creatorId, importId: view.id }),
    ).toMatchObject({ outcome: "paused" });

    const published = await answer(creatorId, view);

    if (published.outcome !== "published") throw new Error(published.outcome);
    expect(await getCourseEditAccess(creatorId, published.handle)).toBe(
      "allowed",
    );
  });

  it("refuses another Player viewing, continuing or cancelling it", async () => {
    const { view } = await pausedImport();
    expect(
      await needsRating.inspect({ actorId: otherId, importId: view.id }),
    ).toEqual(FORBIDDEN);
    expect(await answer(otherId, view)).toEqual(FORBIDDEN);
    expect(
      await needsRating.continue({
        actorId: otherId,
        importId: view.id,
        expectedRevision: view.revision,
        intent: { kind: "cancel" },
      }),
    ).toEqual(FORBIDDEN);
    expect(
      await needsRating.inspect({ actorId: creatorId, importId: view.id }),
    ).toMatchObject({ outcome: "paused", import: { revision: view.revision } });
  });

  it("doesn't hand it to another Player who starts one with the same name and image", async () => {
    const { name, image } = await pausedImport();
    const same = {
      target: { kind: "new" as const, name },
      stagedScorecardImageHandle: image,
    };
    expect(await needsRating.start({ actorId: otherId, ...same })).toEqual({
      outcome: "rejected",
      reason: "active_import_conflict",
    });
    expect(
      await needsRating.start({ actorId: creatorId, ...same }),
    ).toMatchObject({ outcome: "paused" });
  });

  it("gives two Players starting the same import at once to only one of them", async () => {
    const same = {
      target: { kind: "new" as const, name: `Race ${crypto.randomUUID()}` },
      stagedScorecardImageHandle: `race-${crypto.randomUUID()}`,
    };
    const outcomes = await Promise.all(
      [creatorId, otherId].map((actorId) =>
        needsRating.start({ actorId, ...same }),
      ),
    );
    expect(outcomes.map(({ outcome }) => outcome).sort()).toEqual([
      "paused",
      "rejected",
    ]);
  });

  it("keeps the Course its creator's when a Platform Admin finishes the import", async () => {
    const { view } = await pausedImport();
    const published = await answer(await fixtures.admin(), view);
    if (published.outcome !== "published") throw new Error(published.outcome);
    expect(await getCourseEditAccess(creatorId, published.handle)).toBe(
      "allowed",
    );
  });

  it("lists a Player's own paused imports, and every Player's for a Platform Admin", async () => {
    const own = await pausedImport();
    const others = await pausedImport(otherId);
    const listed = ({ name, view }: typeof own) => ({
      id: view.id,
      courseName: name,
    });

    expect(await needsRating.getPausedImports(creatorId)).toEqual([
      listed(own),
    ]);
    expect(await needsRating.getPausedImports(otherId)).toEqual([
      listed(others),
    ]);
    expect(await needsRating.getPausedImports(await fixtures.admin())).toEqual([
      listed(others),
      listed(own),
    ]);
  });

  it("leaves finished, cancelled and expired imports out of the list", async () => {
    const finished = await pausedImport();
    await answer(creatorId, finished.view);
    const cancelled = await pausedImport();
    await needsRating.continue({
      actorId: creatorId,
      importId: cancelled.view.id,
      expectedRevision: cancelled.view.revision,
      intent: { kind: "cancel" },
    });
    expect(await needsRating.getPausedImports(creatorId)).toEqual([]);

    const { view } = await pausedImport();
    const expiresAt = required(view.expiresAt, "expiry");
    const listAt = (time: number) =>
      createCourseScorecardImport({
        parseScorecardImage: () => Promise.reject(new Error("unused")),
        now: () => new Date(time),
      }).getPausedImports(creatorId);
    expect(await listAt(expiresAt.getTime() - 1)).toHaveLength(1);
    expect(await listAt(expiresAt.getTime())).toEqual([]);
  });

  it("refuses a Player the store no longer has", async () => {
    expect(
      await imports.start({
        actorId: crypto.randomUUID(),
        target: { kind: "new", name: `Deleted ${crypto.randomUUID()}` },
        stagedScorecardImageHandle: `deleted-${crypto.randomUUID()}`,
      }),
    ).toEqual(FORBIDDEN);
  });

  it("stays open to Platform Admins only when its creator is deleted", async () => {
    const { view } = await pausedImport();
    const admin = await fixtures.admin();
    expect(await deletePlayer(admin, creatorId)).toEqual({ ok: true });
    expect(
      await needsRating.inspect({ actorId: creatorId, importId: view.id }),
    ).toEqual(FORBIDDEN);
    expect(await answer(admin, view)).toMatchObject({ outcome: "published" });
  });
});
