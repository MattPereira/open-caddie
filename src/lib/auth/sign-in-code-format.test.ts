import { expect, it } from "vitest";

import { isSignInCode, normalizeSignInCode } from "./sign-in-code-format";

it("drops every space a Player types or pastes into a code", () => {
  expect(normalizeSignInCode(" 042 517\t")).toBe("042517");
});

it("takes exactly six digits as a code", () => {
  expect(isSignInCode("042517")).toBe(true);
  expect(isSignInCode("04251")).toBe(false);
  expect(isSignInCode("0425177")).toBe(false);
  expect(isSignInCode("x042517")).toBe(false);
  expect(isSignInCode("04251a")).toBe(false);
});
