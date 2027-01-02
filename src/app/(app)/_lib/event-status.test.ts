import { describe, expect, it } from "vitest";

import { eventStatus } from "./event-status";

const today = "2026-06-15";
const unstarted = { isComplete: false, recordedStrokesCount: 0 };
const started = { isComplete: false, recordedStrokesCount: 1 };
const complete = { isComplete: true, recordedStrokesCount: 18 };

describe("an Event's status", () => {
  it.each([
    ["upcoming before its date", "2026-06-16", [unstarted], "upcoming"],
    ["today before anyone scores", today, [unstarted, unstarted], "today"],
    ["today with nobody in it", today, [], "today"],
    [
      "in progress once one stroke is in",
      today,
      [unstarted, started],
      "inProgress",
    ],
    [
      "in progress until every Round is complete",
      today,
      [complete, unstarted],
      "inProgress",
    ],
    ["completed once every Round is", today, [complete, complete], "completed"],
    [
      "completed after its date, whatever is missing",
      "2026-06-14",
      [complete, started],
      "completed",
    ],
  ])("is %s", (_name, date, rounds, status) => {
    expect(eventStatus({ date, today, isViewerPlaying: false, rounds })).toBe(
      status,
    );
  });

  it.each([
    [[complete, started], "inProgress"],
    [[unstarted], "inProgress"],
    [[complete], "completed"],
  ])(
    "follows the Rounds past its date while the Player is still playing",
    (rounds, status) => {
      expect(
        eventStatus({
          date: "2026-06-14",
          today,
          isViewerPlaying: true,
          rounds,
        }),
      ).toBe(status);
    },
  );
});
