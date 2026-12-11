import { describe, expect, it } from "vitest";

import {
  addToOpenTeam,
  assignToTeam,
  removeFromTeams,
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

describe("addToOpenTeam", () => {
  it("fills team one first", () => {
    expect(addToOpenTeam({ one: ["a"], two: [] }, "b")).toEqual({
      one: ["a", "b"],
      two: [],
    });
  });

  it("goes to team two once team one is full", () => {
    expect(addToOpenTeam({ one: ["a", "b"], two: ["c"] }, "d")).toEqual({
      one: ["a", "b"],
      two: ["c", "d"],
    });
  });

  it("leaves teams unchanged when both are full", () => {
    expect(addToOpenTeam({ one: ["a", "b"], two: ["c", "d"] }, "e")).toEqual({
      one: ["a", "b"],
      two: ["c", "d"],
    });
  });
});

describe("removeFromTeams", () => {
  it("takes the id off whichever team it is on", () => {
    expect(removeFromTeams({ one: ["a", "b"], two: ["c"] }, "b")).toEqual({
      one: ["a"],
      two: ["c"],
    });
    expect(removeFromTeams({ one: ["a"], two: ["c", "d"] }, "c")).toEqual({
      one: ["a"],
      two: ["d"],
    });
  });
});
