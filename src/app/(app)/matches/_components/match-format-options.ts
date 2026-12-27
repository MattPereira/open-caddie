import type { MatchFormat } from "../schema";

export const matchFormatOptions: { value: MatchFormat; label: string }[] = [
  { value: "singles_match_play", label: "Singles match play" },
  { value: "three_ball_match_play", label: "Three-ball match play" },
  { value: "four_ball_match_play", label: "Four-ball match play" },
];
