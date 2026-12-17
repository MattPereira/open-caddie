import type { MatchPlayStatus, ScoredContest } from "@/modules/matches";

export type SideTone = "winning" | "losing" | "neutral";

type ContestStatus = Pick<
  ScoredContest,
  "closeOut" | "finalStatus" | "state" | "holesCompleted"
>;

export function matchPlaySideStatus(
  sideId: string,
  contest: ContestStatus,
): { primaryValue: string; primaryLabel?: string; tone: SideTone } {
  const displayedStatus = contest.closeOut ?? contest.finalStatus;
  return {
    primaryValue: formatSideMatchStatus(sideId, displayedStatus),
    primaryLabel: formatMatchStatusSubtext(sideId, contest),
    tone: getSideTone(sideId, displayedStatus),
  };
}

function getSideTone(sideId: string, status: MatchPlayStatus): SideTone {
  if (status.leadingSideId == null || status.holesUp === 0) return "neutral";
  return status.leadingSideId === sideId ? "winning" : "losing";
}

function formatMatchStatusSubtext(sideId: string, contest: ContestStatus) {
  const { closeOut } = contest;
  if (closeOut) {
    return sideId === closeOut.leadingSideId
      ? `${closeOut.holesUp} & ${closeOut.holesRemaining}`
      : "Final";
  }
  if (contest.state === "unstarted") return undefined;
  if (contest.state === "complete") return "Final";
  return `Thru ${contest.holesCompleted}`;
}

function formatSideMatchStatus(sideId: string, status: MatchPlayStatus) {
  if (status.leadingSideId == null || status.holesUp === 0) return "AS";
  return `${status.holesUp} ${status.leadingSideId === sideId ? "UP" : "DN"}`;
}
