import type { MatchFormat } from "@/db/schema";

const FORMATS = {
  singles_match_play: {
    label: "Singles",
    playerCount: 2,
    allowance: 1,
    teamCount: 2,
    teamSize: 1,
  },
  three_ball_match_play: {
    label: "Three-Ball",
    playerCount: 3,
    allowance: 1,
    teamCount: 3,
    teamSize: 1,
  },
  four_ball_match_play: {
    label: "Four-Ball",
    playerCount: 4,
    allowance: 0.9,
    teamCount: 2,
    teamSize: 2,
  },
} as const satisfies Record<
  MatchFormat,
  {
    label: string;
    playerCount: number;
    allowance: number;
    teamCount: number;
    teamSize: number;
  }
>;

export function matchFormatPolicy(format: MatchFormat) {
  return FORMATS[format];
}

export function matchPlayerCountError(format: MatchFormat) {
  const { label, playerCount } = FORMATS[format];
  return `${label[0]}${label.slice(1).toLowerCase()} match play requires exactly ${playerCount} players.`;
}

export function fourBallSplitError() {
  const { playerCount, teamCount } = FORMATS.four_ball_match_play;
  return `Four-ball teams must split the ${playerCount} selected players into ${teamCount} teams.`;
}

export function matchFormatLabel(format: MatchFormat | null | undefined) {
  return format ? FORMATS[format].label : null;
}
