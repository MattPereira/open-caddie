export function formatPosition({
  position,
  tied,
}: {
  position: number;
  tied: boolean;
}) {
  return tied ? `T${position}` : String(position);
}
