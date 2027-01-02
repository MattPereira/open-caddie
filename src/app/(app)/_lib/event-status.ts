export type EventStatus = "upcoming" | "today" | "inProgress" | "completed";

export function eventStatus({
  date,
  today,
  isViewerPlaying,
  rounds,
}: {
  date: string;
  today: string;
  isViewerPlaying: boolean;
  rounds: { isComplete: boolean; recordedStrokesCount: number }[];
}): EventStatus {
  if (date > today) return "upcoming";
  if (date < today && !isViewerPlaying) return "completed";
  if (rounds.length > 0 && rounds.every((round) => round.isComplete)) {
    return "completed";
  }
  if (date < today) return "inProgress";
  return rounds.some((round) => round.recordedStrokesCount > 0)
    ? "inProgress"
    : "today";
}
