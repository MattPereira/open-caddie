import { expect, it } from "vitest";

import { describeSignInError } from "./sign-in-error";

it("offers a new link when the old one is used or expired", () => {
  expect(describeSignInError("Verification", undefined)).toEqual({
    title: "That sign-in link no longer works",
    description:
      "Each link works once and lasts 24 hours. Enter your email below to get a new one.",
  });
});

it.each([
  ["nobody@example.com", "No account found for nobody@example.com"],
  [undefined, "No account found"],
])("says no account matches when the rejected email is %j", (email, title) => {
  expect(describeSignInError("AccessDenied", email)).toEqual({
    title,
    description:
      "Try another email, or ask the person who runs your club to add you.",
  });
});

it("doesn't blame the account for any other failure", () => {
  expect(describeSignInError("Configuration", undefined)).toEqual({
    title: "We couldn't sign you in",
    description: "Something went wrong on our end. Please try again.",
  });
});
