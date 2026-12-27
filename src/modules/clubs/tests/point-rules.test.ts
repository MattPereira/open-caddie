import { describe, expect, it } from "vitest";

import { PointRulesSchema, type PointRules } from "@/modules/clubs";

const RULES: PointRules = {
  participation: 5,
  pars: 1,
  birdies: 2,
  eagles: 3,
  aces: 10,
  strokes: { positions: [10, 5] },
  putts: { positions: [4, 2] },
  greenies: {
    tiers: [
      { maxFt: 3, pts: 2 },
      { maxFt: null, pts: 1 },
    ],
  },
};

function errors(input: unknown) {
  const result = PointRulesSchema.safeParse(input);
  if (result.success) throw new Error("expected the rules to be refused");
  return result.error.issues.map((i) => [i.path.join("."), i.message]);
}

describe("PointRulesSchema", () => {
  it("asks for a number when a tier's max feet is cleared", () => {
    const greenies = { tiers: [{ maxFt: "", pts: 2 }] };
    expect(errors({ ...RULES, greenies })).toEqual([
      ["greenies.tiers.0.maxFt", "Must be a number"],
    ]);
  });

  it("accepts Point Rules with several positions and tiers", () => {
    expect(PointRulesSchema.parse(RULES)).toEqual(RULES);
  });

  it.each([
    ["Must be a number", "five"],
    ["Must be a whole number", 1.5],
    ["Cannot be negative", -1],
  ])("refuses a points value: %s", (message, participation) => {
    expect(errors({ ...RULES, participation })).toEqual([
      ["participation", message],
    ]);
  });

  it("refuses rules with no Strokes or Putts positions", () => {
    expect(
      errors({
        ...RULES,
        strokes: { positions: [] },
        putts: { positions: [] },
      }),
    ).toEqual([
      ["strokes.positions", "At least one position is required"],
      ["putts.positions", "At least one position is required"],
    ]);
  });

  it("refuses rules with no Greenie tiers", () => {
    expect(errors({ ...RULES, greenies: { tiers: [] } })).toEqual([
      ["greenies.tiers", "At least one tier is required"],
    ]);
  });
});
