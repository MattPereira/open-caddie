export const HOLE_COUNT = 18;

export const HOLE_NUMBERS: readonly number[] = Array.from(
  { length: HOLE_COUNT },
  (_, i) => i + 1,
);

export function handicapStrokesOnHole(strokes: number, strokeIndex: number) {
  const everyHole = Math.floor(strokes / HOLE_COUNT);
  const leftOver = strokes - everyHole * HOLE_COUNT;
  return everyHole + Math.min(1, Math.max(0, leftOver - (strokeIndex - 1)));
}
