import { describe, expect, it } from "vitest";

import { matchPlaySideStatus } from "./match-play-side-status";

const inProgress = {
  closeOut: null,
  finalStatus: { leadingSideId: "a", holesUp: 2 },
  state: "in_progress",
  holesCompleted: 9,
} as const;

describe("matchPlaySideStatus", () => {
  it("shows the lead and the holes played while the Match is live", () => {
    expect(matchPlaySideStatus("a", inProgress)).toEqual({
      primaryValue: "2 UP",
      primaryLabel: "Thru 9",
      tone: "winning",
    });
    expect(matchPlaySideStatus("b", inProgress)).toEqual({
      primaryValue: "2 DN",
      primaryLabel: "Thru 9",
      tone: "losing",
    });
  });

  it("shows the close-out margin, not the later lead, once the Match is decided", () => {
    const closedOut = {
      closeOut: { leadingSideId: "a", holesUp: 3, holesRemaining: 2 },
      finalStatus: { leadingSideId: "a", holesUp: 5 },
      state: "complete",
      holesCompleted: 18,
    } as const;
    expect(matchPlaySideStatus("a", closedOut)).toEqual({
      primaryValue: "3 UP",
      primaryLabel: "3 & 2",
      tone: "winning",
    });
    expect(matchPlaySideStatus("b", closedOut)).toEqual({
      primaryValue: "3 DN",
      primaryLabel: "Final",
      tone: "losing",
    });
  });

  it("calls a Match level as all square with a neutral tone", () => {
    expect(
      matchPlaySideStatus("a", {
        ...inProgress,
        finalStatus: { leadingSideId: null, holesUp: 0 },
      }),
    ).toMatchObject({ primaryValue: "AS", tone: "neutral" });
  });

  it("says Final for a Match played out to the 18th", () => {
    expect(
      matchPlaySideStatus("a", {
        ...inProgress,
        state: "complete",
        holesCompleted: 18,
      }).primaryLabel,
    ).toBe("Final");
  });

  it("has no label before a hole is scored", () => {
    expect(
      matchPlaySideStatus("a", {
        ...inProgress,
        finalStatus: { leadingSideId: null, holesUp: 0 },
        state: "unstarted",
        holesCompleted: 0,
      }).primaryLabel,
    ).toBeUndefined();
  });
});
