export const HOLE_COUNT = 18;

export const HOLE_NUMBERS: readonly number[] = Array.from(
  { length: HOLE_COUNT },
  (_, i) => i + 1,
);

export function handicapStrokesOnHole(
  handicapStrokes: number,
  strokeIndex: number,
) {
  const everyHole = Math.floor(handicapStrokes / HOLE_COUNT);
  const leftOver = handicapStrokes - everyHole * HOLE_COUNT;
  return everyHole + Math.min(1, Math.max(0, leftOver - (strokeIndex - 1)));
}
