import {
  matchFormatLabel,
  scoreMatchPlay,
  type ScoredContest,
} from "@/modules/matches";

type SummarizedMatch = Omit<Parameters<typeof scoreMatchPlay>[0], "rounds"> & {
  rounds: (Parameters<typeof scoreMatchPlay>[0]["rounds"][number] & {
    name: string;
  })[];
};

export function summarizeMatch({ rounds, ...match }: SummarizedMatch) {
  const names = new Map(rounds.map((round) => [round.id, round.name]));
  const scored = scoreMatchPlay({ ...match, rounds });
  const format = matchFormatLabel(match.format) ?? "Match";
  const contest =
    scored.status === "ready" && scored.contests.length === 1
      ? scored.contests[0]
      : null;
  if (!contest) {
    return {
      title: [...names.values()].join(" v ") || format,
      outcome: format,
    };
  }

  const sideName = (side: ScoredContest["sides"][number]) =>
    side.roundIds.map((id) => names.get(id)).join(" & ");
  return {
    title: contest.sides.map(sideName).join(" v "),
    outcome:
      contest.state === "unstarted"
        ? format
        : contestOutcome(contest, sideName),
  };
}

function contestOutcome(
  { closeOut, finalStatus, sides, state }: ScoredContest,
  sideName: (side: ScoredContest["sides"][number]) => string,
) {
  const status = closeOut ?? finalStatus;
  const leader = sides.find((side) => side.id === status.leadingSideId);
  if (state === "in_progress") {
    return leader ? `${sideName(leader)} ${status.holesUp} up` : "All square";
  }
  if (!leader) return "Halved";
  return closeOut
    ? `${sideName(leader)} won ${closeOut.holesUp} & ${closeOut.holesRemaining}`
    : `${sideName(leader)} won ${status.holesUp} up`;
}
