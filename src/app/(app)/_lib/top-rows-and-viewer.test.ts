import { describe, expect, it } from "vitest";

import { topRowsAndViewer } from "./top-rows-and-viewer";

describe("topRowsAndViewer", () => {
  const places = (viewer: number, count = 5) =>
    topRowsAndViewer(
      Array.from({ length: count }, (_, index) => ({
        place: index + 1,
        isViewer: index + 1 === viewer,
      })),
    ).map(({ place }) => place);

  it.each([1, 3])("shows only the top three to the Player in place %d", (n) => {
    expect(places(n)).toEqual([1, 2, 3]);
  });

  it.each([4, 5])("adds the Player in place %d as a fourth row", (n) => {
    expect(places(n)).toEqual([1, 2, 3, n]);
  });

  it("shows the top three to a Player who isn't ranked", () => {
    expect(places(0)).toEqual([1, 2, 3]);
  });

  it("shows a table shorter than three whole", () => {
    expect(places(2, 2)).toEqual([1, 2]);
  });
});
