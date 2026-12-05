import { describe, expect, it } from "vitest";
import { eventGreenies } from "../index";

type Greenie = { hole: number; feet: number; inches: number };

// eventGreenies reads only `greenies`; a full DisplayRound adds nothing here.
function rounds(...greenies: Greenie[][]) {
  return greenies.map((g) => ({ greenies: g })) as unknown as Parameters<
    typeof eventGreenies
  >[0];
}

const spots = (greenies: Greenie[]) =>
  greenies.map((g) => `${g.hole}:${g.feet}'${g.inches}"`);

describe("An event's Greenies", () => {
  it("orders by hole, whatever the order the Rounds arrive in", () => {
    const close7 = { hole: 7, feet: 3, inches: 0 };
    const far3 = { hole: 3, feet: 12, inches: 6 };
    const near3 = { hole: 3, feet: 5, inches: 0 };
    const expected = [`3:5'0"`, `3:12'6"`, `7:3'0"`];

    expect(spots(eventGreenies(rounds([close7, far3], [near3])))).toEqual(
      expected,
    );
    expect(spots(eventGreenies(rounds([near3], [far3, close7])))).toEqual(
      expected,
    );
  });

  it("puts the closest first within a hole, counting inches", () => {
    const farther = { hole: 3, feet: 4, inches: 9 };
    const closer = { hole: 3, feet: 4, inches: 2 };
    const expected = [`3:4'2"`, `3:4'9"`];

    expect(spots(eventGreenies(rounds([farther], [closer])))).toEqual(expected);
    expect(spots(eventGreenies(rounds([closer], [farther])))).toEqual(expected);
  });

  it("is empty when no Round has a Greenie", () => {
    expect(eventGreenies(rounds([], []))).toEqual([]);
  });
});
