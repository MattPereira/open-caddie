import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import { getCourseForEdit, updateCourse } from "../server";
import {
  importActors,
  importsParsing,
  parsedTee,
} from "./scorecard-import-fixtures";

describe("Course Scorecard Import publishing into an existing course", () => {
  const fixtures = createFixtures();
  const run = importActors(fixtures);

  async function storedCourse(handle: string) {
    return required(await getCourseForEdit(handle), "course");
  }

  /** A course with Blue then White tees, 350 yards a hole. */
  async function blueAndWhite() {
    const { course } = await fixtures.course({
      name: `Publishing ${crypto.randomUUID()}`,
      tees: [
        { name: "Blue", rating: "72.4", slope: 131 },
        { name: "White", rating: "69.8", slope: 118 },
      ].map((tee, sortOrder) => ({
        ...tee,
        color: "",
        yardages: Array.from({ length: 18 }, () => 350),
        sortOrder,
      })),
    });
    return storedCourse(course.handle);
  }

  it("updates the matched tee, not another, and adds a new one, trimmed, coloured and in card order", async () => {
    const before = await blueAndWhite();
    const blue = required(before.tees[0], "Blue");
    const white = required(before.tees[1], "White");
    const published = await importsParsing({
      tees: [
        parsedTee("  Gold  ", { color: "gold", rating: 73.1, slope: 135 }),
        parsedTee("  White  ", { color: "white", rating: 70.3, slope: 121 }),
      ],
      holes: [],
    }).start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: before.id },
      stagedScorecardImageHandle: `publishing-${run.tag}`,
    });
    expect(published.outcome).toBe("published");
    if (published.outcome !== "published") return;
    expect(published.import.audit?.events.at(-1)).toMatchObject({
      event: "published",
      actorId: "system",
    });

    const tees = (await storedCourse(before.handle)).tees;
    expect(tees.find((tee) => tee.id === blue.id)).toMatchObject({
      name: "Blue",
      rating: "72.4",
      slope: 131,
      sortOrder: 0,
    });
    expect(tees.find((tee) => tee.id === white.id)).toMatchObject({
      name: "White",
      color: "white",
      rating: "70.3",
      slope: 121,
      sortOrder: 1,
    });
    expect(tees.find((tee) => tee.name.includes("Gold"))).toMatchObject({
      name: "Gold",
      color: "gold",
      sortOrder: 0,
    });
  });

  it("goes stale, audited by the system, when a tee's yardage changes underneath it", async () => {
    const before = await blueAndWhite();
    const paused = await importsParsing({
      tees: [parsedTee("Red")],
      holes: [],
    }).start({
      actorId: run.actorId,
      target: { kind: "existing", courseId: before.id },
      stagedScorecardImageHandle: `stale-yards-${run.tag}`,
    });
    if (paused.outcome !== "paused") throw new Error(paused.outcome);
    const edited = await updateCourse(run.secondActorId, {
      id: before.id,
      handle: before.handle,
      name: before.name,
      imgUrl: before.imgUrl ?? "",
      tees: before.tees.map((tee, index) => ({
        id: tee.id,
        name: tee.name,
        color: tee.color ?? "",
        rating: tee.rating,
        slope: tee.slope,
        yardages: tee.yardages.map((yards, hole) =>
          index === 1 && hole === 0 ? 351 : (yards ?? ("" as const)),
        ),
        sortOrder: tee.sortOrder,
      })),
      holes: before.holes,
    });
    expect(edited.ok).toBe(true);

    const continued = await importsParsing({ tees: [] }).continue({
      actorId: run.actorId,
      importId: paused.import.id,
      expectedRevision: paused.import.revision,
      intent: {
        kind: "resolve",
        teeMetadata: { "tee:0:metadata": { rating: 71, slope: 125 } },
      },
    });
    expect(continued.outcome).toBe("stale");
    if (continued.outcome !== "stale") return;
    expect(
      await importsParsing({ tees: [] }).continue({
        actorId: run.actorId,
        importId: paused.import.id,
        expectedRevision: continued.import.revision,
        intent: { kind: "cancel" },
      }),
    ).toMatchObject({ outcome: "stale", import: { status: "stale" } });
    expect(continued.import.audit?.events.at(-1)).toMatchObject({
      event: "stale",
      actorId: "system",
    });
  });
});
