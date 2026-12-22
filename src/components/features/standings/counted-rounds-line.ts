export function countedRoundsLine(countedRoundLimit: number | null): string {
  if (countedRoundLimit === null) return "All rounds count";
  if (countedRoundLimit === 1) return "Best round counts";
  return `Best ${countedRoundLimit} rounds count`;
}
