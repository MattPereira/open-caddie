import { beforeEach, describe, expect, it } from "vitest";

import { del } from "@/test/mocks/blob";
import { pgCode } from "@/lib/pg-errors";
import { createFixtures } from "@/test/fixtures";
import * as courses from "../server";

const BLOB = "https://abc.public.blob.vercel-storage.com/courses";

describe("Course editing", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;
  let player: Awaited<ReturnType<typeof fixtures.player>>;

  async function stored(handle: string) {
    return courses.getCourseForEdit(handle);
  }

  async function storedTees(handle: string) {
    return (await stored(handle))?.tees ?? [];
  }

  type Course = Awaited<ReturnType<typeof fixtures.course>>["course"];
  type Tee = Awaited<ReturnType<typeof fixtures.course>>["tee"];

  function editOf(
    course: Course,
    tees: Tee[],
    overrides: Partial<courses.CourseUpdateInput> = {},
  ): courses.CourseUpdateInput {
    return {
      id: course.id,
      handle: course.handle,
      name: course.name,
      imgUrl: course.imgUrl ?? "",
      tees: tees.map((tee, index) => ({
        id: tee.id,
        name: tee.name,
        color: tee.color ?? "",
        rating: tee.rating,
        slope: tee.slope,
        yardages: Array.from({ length: 18 }, () => "" as const),
        sortOrder: index,
      })),
      holes: Array.from({ length: 18 }, (_, index) => ({
        hole: index + 1,
        par: 4,
        handicap: index + 1,
      })),
      ...overrides,
    };
  }

  beforeEach(async () => {
    admin = await fixtures.player({ platformAdmin: true });
    player = await fixtures.player();
  });

  describe("updateCourse", () => {
    it("refuses a Player who isn't a Platform Admin", async () => {
      const { course, tee } = await fixtures.course();
      const result = await courses.updateCourse(
        player.id,
        editOf(course, [tee], { name: "Renamed" }),
      );
      expect(result).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect((await stored(course.handle))?.name).toBe(course.name);
    });

    it("saves the course, its tees, yardages and holes", async () => {
      const { course, tee } = await fixtures.course();
      const input = editOf(course, [tee], { name: "New Name" });
      input.tees[0] = {
        ...input.tees[0],
        name: "Black",
        color: " black ",
        slope: 130,
        yardages: input.tees[0].yardages.map((_, i) => (i === 0 ? 420 : "")),
      };
      input.tees.push({
        name: "Red",
        color: "",
        rating: "68.5",
        slope: 110,
        yardages: Array.from({ length: 18 }, () => 300),
        sortOrder: 1,
      });
      input.holes[0] = { hole: 1, par: 5, handicap: 1 };

      const result = await courses.updateCourse(admin.id, input);

      expect(result).toEqual({
        ok: true,
        handle: course.handle,
        renamed: false,
      });
      const saved = await stored(course.handle);
      expect(saved?.name).toBe("New Name");
      expect(
        saved?.tees.map((t) => [
          t.id === tee.id,
          t.name,
          t.color,
          t.rating,
          t.slope,
          t.sortOrder,
        ]),
      ).toEqual([
        [true, "Black", "black", tee.rating, 130, 0],
        [false, "Red", null, "68.5", 110, 1],
      ]);
      expect(saved?.tees[0].yardages).toEqual([420, ...Array(17).fill(null)]);
      expect(saved?.tees[1].yardages).toEqual(Array(18).fill(300));
      expect(saved?.holes).toEqual(input.holes);
    });

    it("removes a tee nobody has used", async () => {
      const { course, tee } = await fixtures.course();
      await fixtures.tee(course.handle);
      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee]),
      );
      expect(result.ok).toBe(true);
      expect((await storedTees(course.handle)).map((t) => t.id)).toEqual([
        tee.id,
      ]);
    });

    it("refuses removing tees used by Tournaments or Rounds, with counts per tee", async () => {
      const t = await fixtures.tournament();
      await fixtures.tournamentPlayer(t);
      const keep = await fixtures.tee(t.course.handle, "Keep");
      const spareTee = await fixtures.tee(t.course.handle, "Spare");
      await fixtures.match(1, { on: { course: t.course, tee: spareTee } });
      await fixtures.match(1, { on: { course: t.course, tee: spareTee } });

      const result = await courses.updateCourse(
        admin.id,
        editOf(t.course, [keep]),
      );

      expect(result).toEqual({
        ok: false,
        error: expect.stringContaining("Cannot remove tees in use"),
      });
      if (result.ok) return;
      expect(result.error).toContain("Blue: 1 tournament(s)");
      expect(result.error).toContain("Blue: 1 round(s)");
      expect(result.error).toContain("Spare: 2 round(s)");
      expect(await storedTees(t.course.handle)).toHaveLength(3);
    });

    it("refuses removing a tee only a Round uses", async () => {
      const { course, tee } = await fixtures.course();
      const spareTee = await fixtures.tee(course.handle, "Spare");
      await fixtures.match(1, { on: { course, tee: spareTee } });
      expect(
        await courses.updateCourse(admin.id, editOf(course, [tee])),
      ).toEqual({
        ok: false,
        error: "Cannot remove tees in use — Spare: 1 round(s)",
      });
    });

    it("refuses removing a tee only a Tournament uses", async () => {
      const t = await fixtures.tournament();
      const keep = await fixtures.tee(t.course.handle, "Keep");
      expect(
        await courses.updateCourse(admin.id, editOf(t.course, [keep])),
      ).toEqual({
        ok: false,
        error: "Cannot remove tees in use — Blue: 1 tournament(s)",
      });
    });

    it("lists a Tournament's tee and a Round's tee in one refusal", async () => {
      const t = await fixtures.tournament();
      const keep = await fixtures.tee(t.course.handle, "Keep");
      const spareTee = await fixtures.tee(t.course.handle, "Spare");
      await fixtures.match(1, { on: { course: t.course, tee: spareTee } });
      expect(
        await courses.updateCourse(admin.id, editOf(t.course, [keep])),
      ).toEqual({
        ok: false,
        error:
          "Cannot remove tees in use — Blue: 1 tournament(s); Spare: 1 round(s)",
      });
    });

    it("throws a database error that isn't a name clash", async () => {
      const { course, tee } = await fixtures.course();
      const input = editOf(course, [tee]);
      input.tees[0].slope = 999;
      const thrown = await courses
        .updateCourse(admin.id, input)
        .catch((e: unknown) => e);
      expect(pgCode(thrown)).toBe("23514");
    });

    it("refuses a handle another course already has", async () => {
      const { course, tee } = await fixtures.course();
      const other = await fixtures.course();
      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee], { handle: other.course.handle, name: "Renamed" }),
      );
      expect(result).toEqual({
        ok: false,
        error: "A course or tee with that name already exists.",
      });
      expect((await stored(course.handle))?.name).toBe(course.name);
    });

    it("refuses a new tee named like an existing one", async () => {
      const { course, tee } = await fixtures.course();
      const input = editOf(course, [tee]);
      input.tees.push({ ...input.tees[0], id: undefined, sortOrder: 1 });
      const result = await courses.updateCourse(admin.id, input);
      expect(result).toEqual({
        ok: false,
        error: "A course or tee with that name already exists.",
      });
      expect(await storedTees(course.handle)).toHaveLength(1);
    });

    it("refuses a course that doesn't exist", async () => {
      const { course, tee } = await fixtures.course();
      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee], { id: 2_000_000_000 }),
      );
      expect(result).toEqual({ ok: false, error: "Course not found." });
    });

    it("on rename, reports it", async () => {
      const { course, tee } = await fixtures.course();
      const handle = `renamed-${crypto.randomUUID()}`;
      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee], { handle }),
      );
      expect(result).toEqual({ ok: true, handle, renamed: true });
      expect((await stored(handle))?.id).toBe(course.id);
      expect(await stored(course.handle)).toBeUndefined();
    });

    it("deletes a replaced image", async () => {
      const oldImg = `${BLOB}/old-${crypto.randomUUID()}.webp`;
      const { course, tee } = await fixtures.course({ imgUrl: oldImg });
      const newImg = `${BLOB}/new-${crypto.randomUUID()}.webp`;

      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee], { imgUrl: newImg }),
      );

      expect(result.ok).toBe(true);
      expect((await stored(course.handle))?.imgUrl).toBe(newImg);
      expect(del).toHaveBeenCalledExactlyOnceWith(oldImg);
    });

    it("keeps a replaced image another Course shows, or one outside the Course folders", async () => {
      const shared = `${BLOB}/shared-${crypto.randomUUID()}.webp`;
      const avatar = shared.replace("/courses/", "/users/");
      await fixtures.course({ scorecardImgUrl: shared });
      for (const imgUrl of [shared, avatar]) {
        const { course, tee } = await fixtures.course({ imgUrl });
        const result = await courses.updateCourse(
          admin.id,
          editOf(course, [tee], { imgUrl: "" }),
        );
        expect(result.ok).toBe(true);
      }
      expect(del).not.toHaveBeenCalled();
    });

    it("refuses a tee of another Course, leaving its yardages", async () => {
      const { course, tee } = await fixtures.course();
      const other = await fixtures.course();
      await fixtures.editTees(other.course.handle, (tees) =>
        tees.map((t) => ({ ...t, yardages: Array(18).fill(350) })),
      );
      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee, other.tee]),
      );
      expect(result).toEqual({
        ok: false,
        error:
          "A tee you're saving is no longer on this course. Reload the page.",
      });
      expect((await storedTees(other.course.handle))[0].yardages).toEqual(
        Array(18).fill(350),
      );
    });

    it("keeps an unchanged image", async () => {
      const img = `${BLOB}/same-${crypto.randomUUID()}.webp`;
      const { course, tee } = await fixtures.course({ imgUrl: img });
      const result = await courses.updateCourse(
        admin.id,
        editOf(course, [tee]),
      );
      expect(result.ok).toBe(true);
      expect(del).not.toHaveBeenCalled();
    });
  });
});
