import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import {
  deletePlayer,
  getImageUploadPermission,
} from "@/modules/players/server";
import { createFixtures, type FixtureCourse } from "@/test/fixtures";
import * as courses from "../server";

import {
  importedCourse,
  imports,
  importsParsing,
  parsedScorecard,
  parsedTee,
} from "./scorecard-import-fixtures";

const LOCKED = {
  ok: false,
  error:
    "Another Player has a Round on this Course, so only Platform Admins can edit it now.",
};
const NOT_THE_CREATOR = {
  ok: false,
  error: "Only a Course's creator or a Platform Admin can edit it.",
};
const FORBIDDEN = { outcome: "rejected", reason: "forbidden" };

describe("Course creator", () => {
  const fixtures = createFixtures();
  let creator: Awaited<ReturnType<typeof fixtures.player>>;
  let other: Awaited<ReturnType<typeof fixtures.player>>;
  let course: FixtureCourse;

  beforeEach(async () => {
    creator = await fixtures.player();
    other = await fixtures.player();
    course = await importedCourse(
      fixtures,
      { scorecard: `creator-${crypto.randomUUID()}` },
      creator.id,
    );
  });

  async function stored() {
    return required(await courses.getCourseForEdit(course.handle), "course");
  }

  async function rename(actorId: string, name = "Renamed") {
    const current = await stored();
    return courses.updateCourse(actorId, {
      id: current.id,
      handle: current.handle,
      name,
      imgUrl: "",
      tees: current.tees.map((tee) => ({
        ...tee,
        color: tee.color ?? "",
        yardages: tee.yardages.map((yards) => yards ?? ("" as const)),
      })),
      holes: current.holes,
    });
  }

  async function playedBy(player: typeof creator) {
    const [tee] = (await stored()).tees;
    await fixtures.match(1, {
      creator: player,
      on: { course, tee: { ...tee, courseId: course.id } },
    });
  }

  function replaceScorecard(
    actorId: string,
    importer = imports,
    courseId = course.id,
  ) {
    return importer.start({
      actorId,
      target: { kind: "existing", courseId },
      stagedScorecardImageHandle: `replacement-${crypto.randomUUID()}`,
    });
  }

  function accessOf(playerId: string, handle = course.handle) {
    return courses.getCourseEditAccess(playerId, handle);
  }

  describe("editing", () => {
    it("lets the creator edit their Course", async () => {
      expect(await accessOf(creator.id)).toBe("allowed");
      expect(await rename(creator.id)).toMatchObject({ ok: true });
      expect((await stored()).name).toBe("Renamed");
    });

    it("lets the creator edit after playing it themselves", async () => {
      await playedBy(creator);
      expect(await accessOf(creator.id)).toBe("allowed");
      expect(await rename(creator.id)).toMatchObject({ ok: true });
    });

    it("refuses the creator once another Player has a Round on it", async () => {
      await playedBy(creator);
      await playedBy(other);
      expect(await accessOf(creator.id)).toBe("locked");
      expect(await rename(creator.id)).toEqual(LOCKED);
      expect((await stored()).name).toBe(course.name);
    });

    it("isn't locked by another Player's Round on a different Course", async () => {
      await fixtures.match(1, { creator: other });
      expect(await accessOf(creator.id)).toBe("allowed");
    });

    it("refuses another Player, with or without Rounds on it", async () => {
      expect(await accessOf(other.id)).toBe("forbidden");
      expect(await rename(other.id)).toEqual(NOT_THE_CREATOR);
      await playedBy(other);
      expect(await accessOf(other.id)).toBe("forbidden");
      expect(await rename(other.id)).toEqual(NOT_THE_CREATOR);
    });

    it("lets a Platform Admin edit a Course another Player has a Round on", async () => {
      await playedBy(other);
      const admin = await fixtures.admin();
      expect(await accessOf(admin)).toBe("allowed");
      expect(await rename(admin)).toMatchObject({ ok: true });
    });

    it("leaves a Course without a creator to Platform Admins", async () => {
      const { course: old } = await fixtures.course();
      expect(await accessOf(creator.id, old.handle)).toBe("forbidden");
      expect(await accessOf(await fixtures.admin(), old.handle)).toBe(
        "allowed",
      );
    });

    it("finds no access to a Course that doesn't exist", async () => {
      expect(await accessOf(creator.id, "no-such-course")).toBe("no_course");
    });
  });

  it("refuses the creator deleting their Course", async () => {
    expect(await courses.deleteCourse(creator.id, course.id)).toEqual({
      ok: false,
      error: "Only Platform Admins can delete courses.",
    });
    expect((await stored()).id).toBe(course.id);
  });

  describe("replacing the scorecard image", () => {
    it("lets the creator replace it", async () => {
      expect(await replaceScorecard(creator.id)).toMatchObject({
        outcome: "published",
        handle: course.handle,
      });
    });

    it("refuses the creator once another Player has a Round on the Course", async () => {
      await playedBy(other);
      expect(await replaceScorecard(creator.id)).toEqual({
        outcome: "rejected",
        reason: "course_locked",
      });
    });

    it("refuses another Player", async () => {
      expect(await replaceScorecard(other.id)).toEqual(FORBIDDEN);
    });

    it("pauses the import when another Player adds a Round while the scorecard is read", async () => {
      const raced = courses.createCourseScorecardImport({
        async parseScorecardImage() {
          await playedBy(other);
          return parsedScorecard({
            tees: [parsedTee("Gold", { rating: 70, slope: 120 })],
          });
        },
      });
      expect(await replaceScorecard(creator.id, raced)).toMatchObject({
        outcome: "paused",
      });
      expect((await stored()).tees.map((tee) => tee.name)).toEqual(["Blue"]);
    });

    describe("when another Player adds a Round while the import is paused", () => {
      const needsRating = importsParsing({ tees: [parsedTee("Gold")] });
      const goldRating = {
        kind: "resolve" as const,
        teeMetadata: { "tee:0:metadata": { rating: 70, slope: 120 } },
      };

      async function lockedImport() {
        const paused = await replaceScorecard(creator.id, needsRating);
        if (paused.outcome !== "paused") throw new Error(paused.outcome);
        await playedBy(other);
        const refused = await needsRating.continue({
          actorId: creator.id,
          importId: paused.import.id,
          expectedRevision: paused.import.revision,
          intent: goldRating,
        });
        if (refused.outcome !== "rejected" || !refused.import)
          throw new Error(refused.outcome);
        return { reason: refused.reason, view: refused.import };
      }

      it("refuses to publish and leaves the import paused", async () => {
        const { reason, view } = await lockedImport();
        expect(reason).toBe("course_locked");
        expect(view.status).toBe("paused");
        expect((await stored()).tees.map((tee) => tee.name)).toEqual(["Blue"]);
      });

      it("lets a Platform Admin publish it", async () => {
        const { view } = await lockedImport();
        expect(
          await needsRating.continue({
            actorId: await fixtures.admin(),
            importId: view.id,
            expectedRevision: view.revision,
            intent: { kind: "resolve" },
          }),
        ).toMatchObject({ outcome: "published" });
        expect((await stored()).tees.map((tee) => tee.name)).toContain("Gold");
      });

      it("lets the creator cancel it", async () => {
        const { view } = await lockedImport();
        expect(
          await needsRating.continue({
            actorId: creator.id,
            importId: view.id,
            expectedRevision: view.revision,
            intent: { kind: "cancel" },
          }),
        ).toMatchObject({ outcome: "cancelled" });
      });
    });
  });

  describe("uploading images", () => {
    async function permission(playerId: string, folder = course.handle) {
      return Promise.all(
        [`courses/${folder}/a.png`, `courses/${folder}/scorecards/a.png`].map(
          (pathname) =>
            getImageUploadPermission(
              playerId,
              pathname,
              courses.getCourseEditAccess,
            ),
        ),
      );
    }

    it("lets the creator upload to their Course's folder while they can edit it", async () => {
      expect(await permission(creator.id)).toEqual(["allowed", "allowed"]);
      await playedBy(other);
      expect(await permission(creator.id)).toEqual(["forbidden", "forbidden"]);
    });

    it("refuses another Player that folder", async () => {
      expect(await permission(other.id)).toEqual(["forbidden", "forbidden"]);
    });

    it("lets any stored Player upload to a new Course's draft folder", async () => {
      const draft = `draft-${crypto.randomUUID()}`;
      expect(await permission(other.id, draft)).toEqual(["allowed", "allowed"]);
      expect(await permission(crypto.randomUUID(), draft)).toEqual([
        "forbidden",
        "forbidden",
      ]);
    });

    it("treats a draft-shaped folder a Course's handle names as that Course's", async () => {
      const handle = `draft-${crypto.randomUUID()}`;
      await fixtures.course({ handle });
      expect(await permission(other.id, handle)).toEqual([
        "forbidden",
        "forbidden",
      ]);
    });
  });

  it("keeps the Course, for Platform Admins to edit, when the creator is deleted", async () => {
    const admin = await fixtures.admin();
    expect(await deletePlayer(admin, creator.id)).toEqual({ ok: true });
    expect((await stored()).id).toBe(course.id);
    expect(await accessOf(creator.id)).toBe("forbidden");
    expect(await rename(admin)).toMatchObject({ ok: true });
  });
});
