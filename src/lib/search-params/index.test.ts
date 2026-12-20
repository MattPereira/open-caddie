import { describe, expect, it } from "vitest";

import { pathWithSearchParams, readSearchParam } from ".";

describe("readSearchParam", () => {
  it("returns undefined when the param is missing", () => {
    expect(readSearchParam({}, "season")).toBeUndefined();
  });

  it("returns a single value", () => {
    expect(readSearchParam({ season: "3" }, "season")).toBe("3");
  });

  it("returns the first of a repeated param", () => {
    expect(readSearchParam({ season: ["1", "2"] }, "season")).toBe("1");
  });
});

describe("pathWithSearchParams", () => {
  it("adds the params to the path", () => {
    expect(pathWithSearchParams("/matches/7", { tab: "rounds" })).toBe(
      "/matches/7?tab=rounds",
    );
  });

  it("encodes a value that needs it", () => {
    expect(pathWithSearchParams("/clubs/a", { tab: "a&b c" })).toBe(
      "/clubs/a?tab=a%26b+c",
    );
  });

  it("returns the bare path when there are no params", () => {
    expect(pathWithSearchParams("/clubs/a", {})).toBe("/clubs/a");
  });

  it("skips a param given as undefined", () => {
    expect(
      pathWithSearchParams("/clubs/a", { season: undefined, tab: "rounds" }),
    ).toBe("/clubs/a?tab=rounds");
  });

  it("changes the given params and keeps the others", () => {
    const current = new URLSearchParams("season=1&tab=match&sort=name");

    expect(pathWithSearchParams("/clubs/a", { season: "2" }, current)).toBe(
      "/clubs/a?season=2&tab=match&sort=name",
    );
  });

  it("leaves the current params untouched", () => {
    const current = new URLSearchParams("season=1");

    pathWithSearchParams("/clubs/a", { season: "2" }, current);

    expect(current.toString()).toBe("season=1");
  });
});

describe("param names", () => {
  it("rejects a name missing from AppSearchParams", () => {
    // @ts-expect-error "seasons" is not an app search param
    expect(readSearchParam({ season: "3" }, "seasons")).toBeUndefined();
    // @ts-expect-error "tabs" is not an app search param
    expect(pathWithSearchParams("/a", { tabs: "rounds" })).toBe(
      "/a?tabs=rounds",
    );
  });
});
