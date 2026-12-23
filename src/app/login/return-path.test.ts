import { expect, it } from "vitest";

import { failedSignInPath, returnPath } from "./return-path";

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

it("sends a failed sign-in for home to a bare /login", () => {
  expect(failedSignInPath("/")).toBe("/login");
});

it("sends a failed sign-in back to /login, remembering the page it was for", () => {
  expect(failedSignInPath("/clubs/ccgc?season=2&tab=a")).toBe(
    `/login?callbackUrl=${encodeURIComponent("/clubs/ccgc?season=2&tab=a")}`,
  );
});
