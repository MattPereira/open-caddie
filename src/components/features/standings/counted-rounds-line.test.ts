import { describe, expect, it } from "vitest";

import { countedRoundsLine } from "./counted-rounds-line";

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
