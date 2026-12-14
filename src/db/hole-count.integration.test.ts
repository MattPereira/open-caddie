import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { HOLE_COUNT } from "@/modules/courses";

const holeChecks = [
  "tee_yardages_hole_check",
  "course_holes_hole_check",
  "course_holes_handicap_check",
  "round_scores_hole_check",
  "greenies_hole_check",
];

async function constraintDefinition(name: string) {
  const result = await db.execute<{ definition: string }>(
    sql`select pg_get_constraintdef(oid) as definition from pg_constraint where conname = ${name}`,
  );
  return result.rows[0]?.definition;
}

async function roundSummariesDefinition() {
  const result = await db.execute<{ definition: string }>(
    sql`select pg_get_viewdef('round_summaries'::regclass) as definition`,
  );
  return result.rows[0]?.definition ?? "";
}

describe("the database agrees with HOLE_COUNT", () => {
  it.each(holeChecks)("%s allows 1 to HOLE_COUNT", async (name) => {
    const definition = await constraintDefinition(name);

    expect(definition).toMatch(
      new RegExp(`>= 1\\) AND \\(\\w+ <= ${HOLE_COUNT}\\)`),
    );
  });

  it("round_summaries counts a round complete, gives it a differential and all its putts at HOLE_COUNT holes", async () => {
    const definition = await roundSummariesDefinition();
    const counts = [
      ...definition.matchAll(/count\(round_scores\.(\w+)\) = (\d+)/g),
    ].map(([, column, holes]) => ({ column, holes: Number(holes) }));

    expect(counts).toEqual([
      { column: "strokes", holes: HOLE_COUNT },
      { column: "strokes", holes: HOLE_COUNT },
      { column: "putts", holes: HOLE_COUNT },
    ]);
  });
});
