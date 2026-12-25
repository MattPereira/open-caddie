import { describe, expect, it } from "vitest";

import {
  CountedRoundLimitSchema,
  countedRoundLimitFields,
  countedRoundsLine,
  DEFAULT_COUNTED_ROUND_LIMIT,
} from "@/modules/clubs";

function errors(input: unknown) {
  const result = CountedRoundLimitSchema.safeParse(input);
  if (result.success) throw new Error("expected the limit to be refused");
  return result.error.issues.map((i) => [i.path.join("."), i.message]);
}

describe("Counted Round limit", () => {
  it.each([1, 99])("accepts a limit of %i", (best) => {
    expect(
      CountedRoundLimitSchema.parse({ everyRoundCounts: false, best }),
    ).toBe(best);
  });

  it.each([
    [0, "Must be from 1 to 99"],
    [100, "Must be from 1 to 99"],
    [2.5, "Must be a whole number"],
    ["", "Enter how many Rounds count"],
  ])("refuses %j with the switch off", (best, message) => {
    expect(errors({ everyRoundCounts: false, best })).toEqual([
      ["best", message],
    ]);
  });

  it.each([10, "", 0])(
    "saves no limit when every Round counts, whatever the number (%j)",
    (best) => {
      expect(
        CountedRoundLimitSchema.parse({ everyRoundCounts: true, best }),
      ).toBeNull();
    },
  );

  it("shows a Club's limit with the switch off", () => {
    expect(countedRoundLimitFields(3)).toEqual({
      everyRoundCounts: false,
      best: 3,
    });
  });

  it("shows a Club with no limit with the switch on, and 10 to switch back to", () => {
    expect(countedRoundLimitFields(null)).toEqual({
      everyRoundCounts: true,
      best: DEFAULT_COUNTED_ROUND_LIMIT,
    });
  });
});

describe("countedRoundsLine", () => {
  it("names the limit when several Rounds count", () => {
    expect(countedRoundsLine(10)).toBe("Best 10 rounds count");
  });

  it("uses the singular when one Round counts", () => {
    expect(countedRoundsLine(1)).toBe("Best round counts");
  });

  it("says every Round counts when there is no limit", () => {
    expect(countedRoundsLine(null)).toBe("All rounds count");
  });
});
