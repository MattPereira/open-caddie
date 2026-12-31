import { expect, it } from "vitest";

import { describeSignInError } from "./sign-in-error";

it("offers a new link when the old one is used or expired", () => {
  expect(describeSignInError("INVALID_TOKEN", undefined)).toEqual({
    title: "That sign-in link no longer works",
    description:
      "Each link works once, and only for a limited time. Enter your email below to get a code instead.",
  });
});

it("asks a limited browser to wait", () => {
  expect(describeSignInError("TOO_MANY_TRIES", undefined)).toEqual({
    title: "Too many tries",
    description: "Wait a few minutes and try again.",
  });
});

it.each([
  ["nobody@example.com", "No account found for nobody@example.com"],
  [undefined, "No account found"],
])("says no account matches when the refused email is %j", (email, title) => {
  expect(describeSignInError("AccessDenied", email)).toEqual({
    title,
    description:
      "Try another email, or ask the person who runs your club to add you.",
  });
});

it.each([
  ["pat@example.com", "Google hasn't verified pat@example.com"],
  [undefined, "Google hasn't verified your email"],
  ["", "Google hasn't verified your email"],
])(
  "offers a code when Google hasn't verified the refused email %j",
  (email, title) => {
    expect(describeSignInError("GOOGLE_EMAIL_NOT_VERIFIED", email)).toEqual({
      title,
      description: "Enter your email below to get a code instead.",
    });
  },
);

it.each(["signup_disabled", "new_user_signup_disabled"])(
  "says no account matches when Better Auth refuses a sign-up with %s",
  (error) => {
    expect(describeSignInError(error, undefined).title).toBe(
      "No account found",
    );
  },
);

it.each(["access_denied", "failed_to_create_session", "Verification"])(
  "doesn't blame the account for %s",
  (error) => {
    expect(describeSignInError(error, undefined)).toEqual({
      title: "We couldn't sign you in",
      description: "Something went wrong on our end. Please try again.",
    });
  },
);
