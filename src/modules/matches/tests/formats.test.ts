import { describe, expect, it } from "vitest";

import { matchFormatLabel } from "@/modules/matches";

describe("matchFormatLabel", () => {
  it.each([
    ["singles_match_play", "Singles"],
    ["three_ball_match_play", "Three-Ball"],
    ["four_ball_match_play", "Four-Ball"],
  ] as const)("labels %s as %s", (format, label) => {
    expect(matchFormatLabel(format)).toBe(label);
  });

  it("has no label without a format", () => {
    expect(matchFormatLabel(null)).toBeNull();
    expect(matchFormatLabel(undefined)).toBeNull();
  });
});
