import { describe, expect, it } from "vitest";

import { HOLE_COUNT } from "@/modules/courses";
import { createFixtures, fixturePar } from "@/test/fixtures";
import * as courses from "../server";

describe("Course stats reads", () => {
  const fixtures = createFixtures();

  function allHoles(strokes: number, putts: number | null = 2) {
    return Array.from({ length: HOLE_COUNT }, (_, index) => ({
      hole: index + 1,
      strokes,
      putts,
    }));
  }

  async function roundOn(
    on: Awaited<ReturnType<typeof fixtures.course>>,
    firstName: string,
  ) {
    const player = await fixtures.player({ firstName });
    return fixtures.casualRound({
      playerId: player.id,
      courseHandle: on.course.handle,
      teeId: on.tee.id,
    });
  }

  describe("getAllCourses", () => {
    it("lists each course with its first tee, holes and counts", async () => {
      const on = await fixtures.course({
        tees: [
          { name: "Black", rating: "74.2", slope: 139 },
          { name: "White", rating: "69.1", slope: 118 },
        ].map((tee, sortOrder) => ({
          ...tee,
          color: "",
          yardages: Array.from({ length: HOLE_COUNT }, () => "" as const),
          sortOrder,
        })),
      });
      const round = await roundOn(on, "Ann");
      await roundOn(on, "Bo");
      await fixtures.greenie(round.id, 3, { feet: 4, inches: 0 });

      const listed = (await courses.getAllCourses()).find(
        (course) => course.id === on.course.id,
      );
      expect(listed).toEqual({
        ...on.course,
        rating: "74.2",
        slope: 139,
        holes: Array.from({ length: HOLE_COUNT }, (_, index) => ({
          courseId: on.course.id,
          hole: index + 1,
          par: fixturePar(index + 1),
          handicap: index + 1,
        })),
        roundCount: 2,
        greenieCount: 1,
      });
    });

    it("lists a course without tees or rounds with zeros", async () => {
      const handle = `bare-${crypto.randomUUID()}`;
      const created = await courses.createCourse(await fixtures.admin(), {
        handle,
        name: `Bare ${handle}`,
        imgUrl: "",
        tees: [],
        holes: [{ hole: 1, par: 4, handicap: 1 }],
      });
      if (!created.ok) throw new Error(created.error);
      const listed = (await courses.getAllCourses()).find(
        (course) => course.id === created.id,
      );
      expect(listed).toMatchObject({
        rating: "0",
        slope: 0,
        roundCount: 0,
        greenieCount: 0,
      });
    });
  });

  describe("leaderboards", () => {
    it("ranks complete rounds by fewest strokes, up to the limit", async () => {
      const on = await fixtures.course();
      const [best, middle, worst, incomplete] = await Promise.all(
        ["Ann", "Bo", "Cy", "Di"].map((name) => roundOn(on, name)),
      );
      await fixtures.scores(best.id, allHoles(3));
      await fixtures.scores(middle.id, allHoles(4));
      await fixtures.scores(worst.id, allHoles(5));
      await fixtures.scores(incomplete.id, allHoles(1).slice(1));

      const lowest = await courses.getLowestRoundsByCourseId(on.course.id, 2);
      expect(
        lowest.map((row) => [row.roundId, row.firstName, row.totalStrokes]),
      ).toEqual([
        [best.id, "Ann", 54],
        [middle.id, "Bo", 72],
      ]);
      expect(
        await courses.getLowestRoundsByCourseId(on.course.id),
      ).toHaveLength(3);
    });

    it("ranks complete rounds with every putt by fewest putts", async () => {
      const on = await fixtures.course();
      const [fewer, more, missingPutt] = await Promise.all(
        ["Ann", "Bo", "Cy"].map((name) => roundOn(on, name)),
      );
      await fixtures.scores(fewer.id, allHoles(4, 1));
      await fixtures.scores(more.id, allHoles(4, 2));
      await fixtures.scores(missingPutt.id, [
        ...allHoles(4, 1).slice(1),
        { hole: 1, strokes: 4, putts: null },
      ]);

      const fewest = await courses.getFewestPuttsRoundsByCourseId(on.course.id);
      expect(
        fewest.map((row) => [row.roundId, row.firstName, row.totalPutts]),
      ).toEqual([
        [fewer.id, "Ann", 18],
        [more.id, "Bo", 36],
      ]);
    });

    it("keeps the closest greenie on each hole", async () => {
      const on = await fixtures.course();
      const far = await roundOn(on, "Ann");
      const near = await roundOn(on, "Bo");
      await fixtures.greenie(far.id, 3, { feet: 4, inches: 6 });
      await fixtures.greenie(near.id, 3, { feet: 4, inches: 2 });
      await fixtures.greenie(far.id, 7, { feet: 10, inches: 0 });

      const closest = await courses.getClosestGreeniesByCourseId(on.course.id);
      expect(
        closest.map((row) => [row.hole, row.firstName, row.feet, row.inches]),
      ).toEqual([
        [3, "Bo", 4, 2],
        [7, "Ann", 10, 0],
      ]);
    });
  });
});
