import { expect, it } from "vitest";

import { returnPath } from "./return-path";

it.each(["/", "/matches/5", "/clubs/ccgc?season=2&tab=a"])(
  "returns to %s",
  (path) => {
    expect(returnPath(path)).toBe(path);
  },
);

it.each([
  undefined,
  "",
  "matches/5",
  "https://evil.test/matches/5",
  "//evil.test",
  "/\\evil.test",
  "/\t/evil.test",
  "/.//evil.test",
  "//",
  ["/matches/5", "/matches/6"],
])("goes home instead of to %j", (callbackUrl) => {
  expect(returnPath(callbackUrl)).toBe("/");
});
