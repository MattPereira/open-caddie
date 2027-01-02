// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { HOLE_NUMBERS } from "@/modules/courses";
import {
  TournamentLeaderboardDialog,
  type TournamentLeaderboardRound,
} from "./tournament-leaderboard-dialog";

const holes = HOLE_NUMBERS.map((hole) => ({ hole, strokeIndex: 19 - hole }));

const played = (count: number, strokes: number) =>
  Array.from({ length: count }, () => strokes);

let nextId = 1;

function round(
  lastName: string,
  playingHandicap: number,
  strokes: number[],
  overrides: Partial<TournamentLeaderboardRound> = {},
): TournamentLeaderboardRound {
  const totalStrokes = strokes.reduce((total, score) => total + score, 0);
  return {
    id: nextId++,
    playerId: lastName,
    firstName: null,
    lastName,
    username: null,
    image: null,
    isGuest: false,
    playingHandicap,
    recordedStrokesCount: strokes.length,
    recordedPuttsCount: strokes.length,
    totalStrokes,
    totalPutts: strokes.length * 2,
    netStrokes: null,
    greenies: [],
    scores: HOLE_NUMBERS.map((hole) => ({
      hole,
      par: 4,
      strokes: strokes[hole - 1] ?? null,
      putts: strokes[hole - 1] == null ? null : 2,
    })),
    ...overrides,
  };
}

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function open(rounds: TournamentLeaderboardRound[], currentRoundId = 0) {
  act(() =>
    root.render(
      <TournamentLeaderboardDialog
        currentRoundId={currentRoundId}
        rounds={rounds}
        holes={holes}
      />,
    ),
  );
  act(() => required(document.querySelector("button"), "trigger").click());
}

const rows = () =>
  [...document.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("td")].flatMap((cell, column) =>
      column === 0
        ? [...cell.querySelectorAll("span:not(:has(span))")].map(
            (part) => part.textContent,
          )
        : [cell.textContent],
    ),
  );

describe("the Tournament Leaderboard on the play page", () => {
  it("heads each column", () => {
    open([round("a", 0, played(1, 4))]);

    expect(
      [...document.querySelectorAll("th")].map((head) => head.textContent),
    ).toEqual(["Player", "Thru", "Net to Par", "Str", "Putts"]);
  });

  it("ranks Players through different holes by Net to Par, not strokes so far", () => {
    open([
      round("through-5", 0, played(5, 5)),
      round("through-12", 0, played(12, 4)),
    ]);

    expect(rows()).toEqual([
      ["1", "through-12", "12", "E", "48", "24"],
      ["2", "through-5", "5", "+5.0", "25", "10"],
    ]);
  });

  it("gives Playing Handicap strokes on the holes the Course's Stroke Index puts them", () => {
    open([
      round("early", 9, played(9, 5)),
      round("full", 18, played(9, 5)),
      round("late", 10, played(9, 5)),
    ]);

    expect(
      rows().map(([position, name, , net]) => [position, name, net]),
    ).toEqual([
      ["1", "full", "E"],
      ["2", "late", "+8.0"],
      ["3", "early", "+9.0"],
    ]);
  });

  it("marks Players who share a position as tied", () => {
    open([
      round("third", 0, played(3, 5)),
      round("b", 0, played(3, 4)),
      round("a", 0, played(3, 4)),
      round("leader", 0, played(3, 3)),
    ]);

    expect(rows().map(([position, name]) => [position, name])).toEqual([
      ["1", "leader"],
      ["T2", "a"],
      ["T2", "b"],
      ["4", "third"],
    ]);
  });

  it("lists Players with no scored hole last, by name, with dashes", () => {
    open([
      round("z", 0, []),
      round("y", 0, []),
      round("scored", 0, played(1, 9)),
    ]);

    expect(rows()).toEqual([
      ["1", "scored", "1", "+5.0", "9", "2"],
      ["—", "y", "—", "—", "—", "—"],
      ["—", "z", "—", "—", "—", "—"],
    ]);
  });

  it("marks a Guest, and the Round being scored", () => {
    const guest = round("guest", 0, played(1, 4), { isGuest: true });
    open([round("member", 0, played(1, 3)), guest], guest.id);

    expect(rows().map((cells) => cells.includes("Guest"))).toEqual([
      false,
      true,
    ]);
    expect(
      document.querySelector("tr[data-state=selected]")?.textContent,
    ).toContain("guest");
  });

  it("shows nothing without a Round", () => {
    act(() =>
      root.render(
        <TournamentLeaderboardDialog
          currentRoundId={1}
          rounds={[]}
          holes={holes}
        />,
      ),
    );

    expect(document.querySelector("button")).toBeNull();
  });
});
