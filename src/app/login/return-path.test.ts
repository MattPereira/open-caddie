import { expect, it } from "vitest";

import { loginPath, returnPath } from "./return-path";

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

it("sends a sign-in for home to a bare /login", () => {
  expect(loginPath("/")).toBe("/login");
});

it("sends a sign-in to /login, remembering the page it was for", () => {
  expect(loginPath("/clubs/ccgc?season=2&tab=a")).toBe(
    `/login?callbackUrl=${encodeURIComponent("/clubs/ccgc?season=2&tab=a")}`,
  );
});

it.each([
  ["/", "/login?error=TOO_MANY_TRIES"],
  ["/matches/5", "/login?callbackUrl=%2Fmatches%2F5&error=TOO_MANY_TRIES"],
])("sends a sign-in for %s to /login with its error", (returnTo, path) => {
  expect(loginPath(returnTo, "TOO_MANY_TRIES")).toBe(path);
});
