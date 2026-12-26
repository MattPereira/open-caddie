import { describe, expect, it } from "vitest";

import {
  assignToTeam,
  rosterFor,
  rosterFromSides,
  seatPlayer,
} from "./team-assignment";

describe("assignToTeam", () => {
  it("puts an unassigned id on the chosen team", () => {
    expect(assignToTeam({ one: ["a"], two: [] }, "b", 2)).toEqual({
      one: ["a"],
      two: ["b"],
    });
  });

  it("does nothing when the id is already on the chosen team", () => {
    expect(assignToTeam({ one: ["a"], two: [] }, "a", 1)).toBeNull();
  });

  it("refuses an unassigned id when the chosen team is full", () => {
    expect(assignToTeam({ one: ["a", "b"], two: [] }, "c", 1)).toBeNull();
  });

  it("swaps with the full team's first member when moving across", () => {
    expect(assignToTeam({ one: ["a", "b"], two: ["c", "d"] }, "d", 1)).toEqual({
      one: ["b", "d"],
      two: ["c", "a"],
    });
  });

  it("swaps the other way too", () => {
    expect(assignToTeam({ one: ["a"], two: ["c", "d"] }, "a", 2)).toEqual({
      one: ["c"],
      two: ["d", "a"],
    });
  });

  it("moves across to a team with room without displacing anyone", () => {
    expect(assignToTeam({ one: ["a", "b"], two: ["c"] }, "a", 2)).toEqual({
      one: ["b"],
      two: ["c", "a"],
    });
  });
});

describe("rosterFor", () => {
  it("keeps the Players who still fit when the format gets smaller", () => {
    expect(rosterFor("singles_match_play", ["a", "b", "c"])).toEqual({
      playerIds: ["a", "b"],
      teamOnePlayerIds: [],
      teamTwoPlayerIds: [],
    });
  });

  it("puts the two Players of a Singles on opposite teams in a Four-Ball", () => {
    expect(rosterFor("four_ball_match_play", ["a", "b"])).toEqual({
      playerIds: ["a", "b"],
      teamOnePlayerIds: ["a"],
      teamTwoPlayerIds: ["b"],
    });
  });

  it("fills the emptier team around the Players already on one", () => {
    expect(
      rosterFor("four_ball_match_play", ["a", "b", "c"], {
        one: ["b", "c"],
        two: [],
      }),
    ).toEqual({
      playerIds: ["b", "a", "c"],
      teamOnePlayerIds: ["b", "c"],
      teamTwoPlayerIds: ["a"],
    });
  });

  it("leaves a Player on Team B there", () => {
    expect(
      rosterFor("four_ball_match_play", ["a", "b"], { one: [], two: ["a"] }),
    ).toEqual({
      playerIds: ["b", "a"],
      teamOnePlayerIds: ["b"],
      teamTwoPlayerIds: ["a"],
    });
  });
});

describe("rosterFromSides", () => {
  it("lists a Four-Ball's Players across the teams, so opponents stay opponents in a Singles", () => {
    const { playerIds } = rosterFromSides([
      ["a", "b"],
      ["c", "d"],
    ]);

    expect(playerIds).toEqual(["a", "c", "b", "d"]);
    expect(rosterFor("singles_match_play", playerIds).playerIds).toEqual([
      "a",
      "c",
    ]);
  });
});

describe("seatPlayer", () => {
  it("fills an empty seat", () => {
    expect(seatPlayer([["a"], []], 1, 0, "b")).toEqual([["a"], ["b"]]);
  });

  it("replaces the Player in a taken seat", () => {
    expect(seatPlayer([["a", "b"]], 0, 0, "c")).toEqual([["c", "b"]]);
  });

  it("swaps two Players seated on different teams", () => {
    expect(
      seatPlayer(
        [
          ["a", "b"],
          ["c", "d"],
        ],
        0,
        1,
        "c",
      ),
    ).toEqual([
      ["a", "c"],
      ["b", "d"],
    ]);
  });

  it("moves a seated Player to an empty seat on the other team", () => {
    expect(seatPlayer([["a", "b"], ["c"]], 1, 1, "a")).toEqual([
      ["b"],
      ["c", "a"],
    ]);
  });

  it("changes nothing when the Player already has the seat", () => {
    expect(seatPlayer([["a"], ["b"]], 0, 0, "a")).toEqual([["a"], ["b"]]);
  });
});
