import { expect, it } from "vitest";

import { failedSignInReturnPath, returnPath } from "./return-path";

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

it.each(["authjs.callback-url", "__Secure-authjs.callback-url"])(
  "returns to the page a failed sign-in was for, from the %s cookie",
  (cookie) => {
    expect(
      failedSignInReturnPath((name) =>
        name === cookie ? "https://opencaddie.test/matches/5?tab=a" : undefined,
      ),
    ).toBe("/matches/5?tab=a");
  },
);

it.each([undefined, "not a url", "https://opencaddie.test//evil.test"])(
  "goes home after a failed sign-in when the cookie is %j",
  (value) => {
    expect(failedSignInReturnPath(() => value)).toBe("/");
  },
);
