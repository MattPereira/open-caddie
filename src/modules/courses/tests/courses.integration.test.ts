import { beforeEach, describe, expect, it, vi } from "vitest";

import { createFixtures, fixturePar } from "@/test/fixtures";
import { HOLE_COUNT } from "@/modules/courses";
import * as courses from "../server";
import { importedCourse } from "./scorecard-import-fixtures";

const { del } = vi.hoisted(() => ({ del: vi.fn() }));
vi.mock("@vercel/blob", () => ({ del }));

const BLOB = "https://abc.public.blob.vercel-storage.com";

describe("Courses", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;
  let player: Awaited<ReturnType<typeof fixtures.player>>;

  async function stored(handle: string) {
    return courses.getCourseForEdit(handle);
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
    player = await fixtures.player();
    del.mockReset();
  });

  describe("tee helpers", () => {
    it("finds a course id by handle, or null", async () => {
      const { course } = await fixtures.course();
      expect(await courses.getCourseIdByHandle(course.handle)).toBe(course.id);
      expect(
        await courses.getCourseIdByHandle(`missing-${crypto.randomUUID()}`),
      ).toBeNull();
    });

    it("knows whether a tee belongs to a course", async () => {
      const a = await fixtures.course();
      const b = await fixtures.course();
      expect(await courses.isTeeForCourse(a.tee.id, a.course.id)).toBe(true);
      expect(await courses.isTeeForCourse(b.tee.id, a.course.id)).toBe(false);
    });
  });

  describe("createCourse", () => {
    function createInput(
      overrides: Partial<courses.CourseCreateInput> = {},
    ): courses.CourseCreateInput {
      const suffix = crypto.randomUUID();
      return {
        handle: `course-${suffix}`,
        name: `Course ${suffix}`,
        imgUrl: "",
        tees: [
          {
            name: "Blue",
            color: " blue ",
            rating: "71.2",
            slope: 128,
            yardages: Array.from({ length: 18 }, (_, i) =>
              i === 0 ? 410 : "",
            ),
            sortOrder: 0,
          },
          {
            name: "Red",
            color: "",
            rating: "68.5",
            slope: 110,
            yardages: Array.from({ length: 18 }, () => 300),
            sortOrder: 1,
          },
        ],
        holes: Array.from({ length: 18 }, (_, index) => ({
          hole: index + 1,
          par: index === 0 ? 5 : 4,
          handicap: index + 1,
        })),
        ...overrides,
      };
    }

    it("refuses a Player who isn't a Platform Admin", async () => {
      const input = createInput();
      const result = await courses.createCourse(player.id, input);
      expect(result).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect(await stored(input.handle)).toBeUndefined();
    });

    it("saves the course, its tees in order, yardages and holes", async () => {
      const input = createInput({ imgUrl: `${BLOB}/course.webp` });

      const result = await courses.createCourse(admin.id, input);

      if (!result.ok) throw new Error(result.error);
      expect(result).toEqual({
        ok: true,
        id: expect.any(Number),
        handle: input.handle,
      });
      const saved = await stored(input.handle);
      expect(saved).toMatchObject({
        id: result.id,
        name: input.name,
        imgUrl: `${BLOB}/course.webp`,
        scorecardImgUrl: null,
        holes: input.holes,
      });
      expect(
        saved?.tees.map((t) => [
          t.name,
          t.color,
          t.rating,
          t.slope,
          t.sortOrder,
        ]),
      ).toEqual([
        ["Blue", "blue", "71.2", 128, 0],
        ["Red", null, "68.5", 110, 1],
      ]);
      expect(saved?.tees[0].yardages).toEqual([410, ...Array(17).fill(null)]);
      expect(saved?.tees[1].yardages).toEqual(Array(18).fill(300));
    });

    it("saves a supplied local scorecard image", async () => {
      const input = {
        ...createInput(),
        scorecardImgUrl: "/seed/courses/pebble-beach-scorecard.svg",
      };
      expect((await courses.createCourse(admin.id, input)).ok).toBe(true);
      expect((await stored(input.handle))?.scorecardImgUrl).toBe(
        "/seed/courses/pebble-beach-scorecard.svg",
      );
    });

    it("stores a blank image as none", async () => {
      const input = createInput();
      await courses.createCourse(admin.id, input);
      expect((await stored(input.handle))?.imgUrl).toBeNull();
    });

    it("refuses a handle another course already has, saving nothing", async () => {
      const { course } = await fixtures.course();
      const result = await courses.createCourse(
        admin.id,
        createInput({ handle: course.handle }),
      );
      expect(result).toEqual({
        ok: false,
        error: "A course or tee with that name already exists.",
      });
      expect((await stored(course.handle))?.name).toBe(course.name);
    });

    it("throws a database error that isn't a name clash", async () => {
      const input = createInput();
      input.tees[0].slope = 999;
      await expect(courses.createCourse(admin.id, input)).rejects.toThrow();
      expect(await stored(input.handle)).toBeUndefined();
    });

    it("refuses two tees with one name, saving nothing", async () => {
      const input = createInput();
      input.tees[1] = { ...input.tees[1], name: input.tees[0].name };
      const result = await courses.createCourse(admin.id, input);
      expect(result).toEqual({
        ok: false,
        error: "A course or tee with that name already exists.",
      });
      expect(await stored(input.handle)).toBeUndefined();
    });
  });

  describe("deleteCourse", () => {
    it("refuses a Player who isn't a Platform Admin", async () => {
      const { course } = await fixtures.course();
      const result = await courses.deleteCourse(player.id, course.id);
      expect(result).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect(await stored(course.handle)).toBeDefined();
    });

    it("refuses a course with Tournaments", async () => {
      const t = await fixtures.tournament();
      const result = await courses.deleteCourse(admin.id, t.course.id);
      expect(result).toEqual({
        ok: false,
        error: "Cannot delete: course is assigned to 1 tournament(s).",
      });
      expect(await stored(t.course.handle)).toBeDefined();
    });

    it("refuses a course with Rounds", async () => {
      const { course, tee } = await fixtures.course();
      await fixtures.casualRound({
        courseHandle: course.handle,
        teeId: tee.id,
      });
      await fixtures.casualRound({
        courseHandle: course.handle,
        teeId: tee.id,
      });
      const result = await courses.deleteCourse(admin.id, course.id);
      expect(result).toEqual({
        ok: false,
        error: "Cannot delete: course is assigned to 2 round(s).",
      });
      expect(await stored(course.handle)).toBeDefined();
    });

    it("does nothing for a course that doesn't exist", async () => {
      expect(await courses.deleteCourse(admin.id, 2_000_000_000)).toEqual({
        ok: true,
      });
      expect(del).not.toHaveBeenCalled();
    });

    it("deletes the course and both images", async () => {
      const img = `${BLOB}/img-${crypto.randomUUID()}.webp`;
      const scorecard = `${BLOB}/card-${crypto.randomUUID()}.webp`;
      const course = await importedCourse(fixtures, { course: img, scorecard });

      const result = await courses.deleteCourse(admin.id, course.id);

      expect(result).toEqual({ ok: true });
      expect(await stored(course.handle)).toBeUndefined();
      expect(del.mock.calls.map(([url]) => url).sort()).toEqual(
        [scorecard, img].sort(),
      );
    });
  });

  type TeeSetup = {
    name: string;
    rating?: string;
    slope?: number;
    yardages?: Record<number, number>;
  };

  function teeInput(tee: TeeSetup, sortOrder: number) {
    return {
      name: tee.name,
      color: "",
      rating: tee.rating ?? "70",
      slope: tee.slope ?? 120,
      yardages: Array.from(
        { length: HOLE_COUNT },
        (_, index) => tee.yardages?.[index + 1] ?? ("" as const),
      ),
      sortOrder,
    };
  }

  // Tees are stored in the order given. Holes are given last-to-first so
  // ordering comes from the read, not the write.
  async function courseWith({
    tees = [],
    imgUrl = "",
  }: { tees?: TeeSetup[]; imgUrl?: string } = {}) {
    const suffix = crypto.randomUUID();
    const values = {
      handle: `course-${suffix}`,
      name: `Course ${suffix}`,
      imgUrl,
      tees: tees.map(teeInput),
      holes: Array.from({ length: HOLE_COUNT }, (_, index) => {
        const hole = HOLE_COUNT - index;
        return {
          hole,
          par: hole % 6 === 0 ? 5 : 4,
          handicap: HOLE_COUNT + 1 - hole,
        };
      }),
    };
    const created = await courses.createCourse(await fixtures.admin(), values);
    if (!created.ok) throw new Error(created.error);
    const stored = await courses.getCourseForEdit(values.handle);
    const teeIds = Object.fromEntries(
      (stored?.tees ?? []).map((tee) => [tee.name, tee.id]),
    );
    return {
      course: { id: created.id, handle: values.handle, name: values.name },
      teeIds,
    };
  }

  const expectedHoles = Array.from({ length: HOLE_COUNT }, (_, index) => {
    const hole = index + 1;
    return {
      hole,
      par: hole % 6 === 0 ? 5 : 4,
      handicap: HOLE_COUNT + 1 - hole,
    };
  });

  describe.each([
    ["getCourseByHandle", courses.getCourseByHandle],
    ["getCourseForEdit", courses.getCourseForEdit],
  ])("%s", (_, read) => {
    it("returns undefined for an unknown handle", async () => {
      expect(await read(`missing-${crypto.randomUUID()}`)).toBeUndefined();
    });

    it("returns holes 1 through 18 in order with par and handicap", async () => {
      const { course } = await courseWith();
      expect((await read(course.handle))?.holes).toEqual(expectedHoles);
    });

    it("returns 18 yardages per tee, null where none is saved", async () => {
      const { course } = await courseWith({
        tees: [
          { name: "Blue", yardages: { 1: 410, 9: 520, 18: 385 } },
          { name: "Red" },
        ],
      });
      const tees = (await read(course.handle))?.tees ?? [];
      const expected = Array<number | null>(18).fill(null);
      expected[0] = 410;
      expected[8] = 520;
      expected[17] = 385;
      expect(tees.map((tee) => [tee.name, tee.yardages])).toEqual([
        ["Blue", expected],
        ["Red", Array(18).fill(null)],
      ]);
    });

    it("orders tees by sort order, not by when they were added", async () => {
      const { course, teeIds } = await courseWith({
        tees: [{ name: "Red" }, { name: "White" }],
      });
      const edit = await courses.getCourseForEdit(course.handle);
      if (!edit) throw new Error("course missing");
      const reordered = await courses.updateCourse(await fixtures.admin(), {
        id: course.id,
        handle: course.handle,
        name: course.name,
        imgUrl: "",
        tees: [
          teeInput({ name: "Black" }, 0),
          { ...teeInput({ name: "White" }, 1), id: teeIds.White },
          { ...teeInput({ name: "Red" }, 2), id: teeIds.Red },
        ],
        holes: edit.holes,
      });
      expect(reordered.ok).toBe(true);
      const tees = (await read(course.handle))?.tees ?? [];
      expect(tees.map((tee) => tee.name)).toEqual(["Black", "White", "Red"]);
    });

    it("returns each tee's details", async () => {
      const { course, teeIds } = await courseWith({
        tees: [{ name: "Blue", rating: "71.3", slope: 131 }],
      });
      const [tee] = (await read(course.handle))?.tees ?? [];
      expect(tee).toEqual({
        id: teeIds.Blue,
        name: "Blue",
        color: null,
        rating: "71.3",
        slope: 131,
        sortOrder: 0,
        yardages: Array(18).fill(null),
      });
    });
  });

  describe("getCourseByHandle", () => {
    it("takes rating and slope from the first tee", async () => {
      const { course } = await courseWith({
        tees: [
          { name: "Black", rating: "74.2", slope: 139 },
          { name: "White", rating: "69.1", slope: 118 },
        ],
      });
      expect(await courses.getCourseByHandle(course.handle)).toMatchObject({
        id: course.id,
        handle: course.handle,
        name: course.name,
        rating: "74.2",
        slope: 139,
      });
    });

    it("falls back to zero rating and slope without tees", async () => {
      const { course } = await courseWith();
      expect(await courses.getCourseByHandle(course.handle)).toMatchObject({
        rating: "0",
        slope: 0,
        tees: [],
      });
    });
  });

  describe("getCourseForEdit", () => {
    it("includes the course and scorecard images", async () => {
      const course = await importedCourse(fixtures, {
        course: "https://example.com/course.webp",
        scorecard: "https://example.com/card.webp",
      });
      expect(await courses.getCourseForEdit(course.handle)).toMatchObject({
        id: course.id,
        handle: course.handle,
        name: course.name,
        imgUrl: "https://example.com/course.webp",
        scorecardImgUrl: "https://example.com/card.webp",
      });
    });

    it("has no scorecard image when none was supplied", async () => {
      const { course } = await courseWith();
      expect(await courses.getCourseForEdit(course.handle)).toMatchObject({
        scorecardImgUrl: null,
      });
    });
  });

  describe("getCoursesWithTees", () => {
    it("lists tees in order with total yards, or null when none are saved", async () => {
      const { course, teeIds } = await courseWith({
        tees: [
          { name: "Blue", yardages: { 1: 400, 2: 350, 18: 500 } },
          { name: "White" },
        ],
      });
      const listed = (await courses.getCoursesWithTees()).find(
        (c) => c.handle === course.handle,
      );
      expect(listed).toEqual({
        handle: course.handle,
        name: course.name,
        tees: [
          { id: teeIds.Blue, name: "Blue", totalYards: 1250 },
          { id: teeIds.White, name: "White", totalYards: null },
        ],
      });
    });

    it("lists a course without tees", async () => {
      const { course } = await courseWith();
      const listed = (await courses.getCoursesWithTees()).find(
        (c) => c.handle === course.handle,
      );
      expect(listed?.tees).toEqual([]);
    });
  });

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
});
