import { describe, expect, it } from "vitest";

import {
  fullestDay,
  groupIntoWeekends,
  headcount,
  isWeekendDay,
  monthsOf,
} from "../index";

const day = (iso: string, ...playerIds: string[]) => ({
  day: iso,
  canPlay: playerIds.map((playerId) => ({ playerId })),
});

describe("days", () => {
  it("counts only Saturdays and Sundays as weekend days", () => {
    expect(
      ["2027-01-08", "2027-01-09", "2027-01-10", "2027-01-11"].map(
        isWeekendDay,
      ),
    ).toEqual([false, true, true, false]);
  });

  it("puts a Saturday and the Sunday after it in one weekend", () => {
    expect(groupIntoWeekends([day("2027-01-30"), day("2027-01-31")])).toEqual([
      {
        starts: "2027-01-30",
        saturday: day("2027-01-30"),
        sunday: day("2027-01-31"),
      },
    ]);
  });

  it("keeps a lone Saturday apart from a later weekend's lone Sunday", () => {
    expect(groupIntoWeekends([day("2027-01-23"), day("2027-01-31")])).toEqual([
      { starts: "2027-01-23", saturday: day("2027-01-23") },
      { starts: "2027-01-30", sunday: day("2027-01-31") },
    ]);
  });

  it("finds the day most Players can play, the earliest when tied", () => {
    const days = [
      day("2027-01-09", "a"),
      day("2027-01-10", "a", "b"),
      day("2027-01-16", "a", "b"),
    ];
    expect(fullestDay(days)).toBe(days[1]);
    expect(fullestDay([])).toBeUndefined();
  });

  it("counts who can play", () => {
    expect(headcount(day("2027-01-09", "a", "b"))).toBe(2);
  });

  it("counts a Player who is picking days by their pick, not their saved answer", () => {
    const saved = day("2027-01-09", "a", "b");
    expect(headcount(saved, { playerId: "a", isPicked: true })).toBe(2);
    expect(headcount(saved, { playerId: "a", isPicked: false })).toBe(1);
    expect(headcount(saved, { playerId: "c", isPicked: true })).toBe(3);
  });

  it("names each month once", () => {
    expect(monthsOf([day("2027-01-09"), day("2027-01-10")])).toBe("January");
    expect(monthsOf([day("2027-01-31"), day("2027-02-06")])).toBe(
      "January and February",
    );
  });
});
