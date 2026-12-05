// The hole check constraints and round_summaries view in db/schema.ts
// hard-code 18 holes and must change with HOLE_COUNT.

export const HOLE_COUNT = 18;

export const HOLE_NUMBERS: readonly number[] = Array.from(
  { length: HOLE_COUNT },
  (_, i) => i + 1,
);
