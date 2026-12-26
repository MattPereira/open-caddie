import { describe, expect, it } from "vitest";

import { scoreMatchSkins, toSkinsView } from "@/modules/matches";
import { holes, round } from "./scoring-fixtures";

const ada = {
  ...round(1, 0, { 1: 4 }),
  firstName: "Ada",
  lastName: "Byron",
  username: "ada",
  image: "/ada.jpg",
};
const bo = {
  ...round(2, 0, { 1: 5 }),
  firstName: "Bo",
  lastName: "Diaz",
  username: "bo",
  image: null,
};

function readySkins() {
  const result = scoreMatchSkins([ada, bo], holes);
  if (result.status !== "ready") throw new Error("Expected ready Skins");
  return result;
}

describe("Match Skins view", () => {
  it("names each scored Player and keeps the holes", () => {
    const result = readySkins();
    const view = toSkinsView(result, [bo, ada]);

    expect(view.holes).toBe(result.holes);
    expect(view.players).toEqual([
      {
        ...result.players[0],
        name: "Ada Byron",
        initials: "AB",
        image: "/ada.jpg",
      },
      { ...result.players[1], name: "Bo Diaz", initials: "BD", image: null },
    ]);
  });

  it("refuses a result whose Round is missing", () => {
    expect(() => toSkinsView(readySkins(), [ada])).toThrow("Round 2");
  });
});
