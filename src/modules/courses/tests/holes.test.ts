import { describe, expect, it } from "vitest";
import { handicapStrokesOnHole } from "../index";

describe("handicapStrokesOnHole", () => {
  it("gives one stroke to each hole up to the Stroke Index of the total", () => {
    expect(handicapStrokesOnHole(10, 10)).toBe(1);
    expect(handicapStrokesOnHole(10, 11)).toBe(0);
  });

  it("wraps round for a second stroke past 18", () => {
    expect(handicapStrokesOnHole(20, 2)).toBe(2);
    expect(handicapStrokesOnHole(20, 3)).toBe(1);
    expect(handicapStrokesOnHole(18, 18)).toBe(1);
  });

  it("gives none when there are no strokes", () => {
    expect(handicapStrokesOnHole(0, 1)).toBe(0);
  });

  it("gives the leftover fraction to the next hole", () => {
    expect(handicapStrokesOnHole(10.4, 11)).toBeCloseTo(0.4);
    expect(handicapStrokesOnHole(10.4, 12)).toBe(0);
  });

  it("takes a plus handicap back from the easiest hole up", () => {
    expect(handicapStrokesOnHole(-1.5, 18)).toBeCloseTo(-1);
    expect(handicapStrokesOnHole(-1.5, 17)).toBeCloseTo(-0.5);
    expect(handicapStrokesOnHole(-1.5, 16)).toBe(0);
  });
});
