import { describe, expect, it } from "vitest";

import { lastSignInMethod } from "./last-sign-in-method";

function withCookie(cookie: string) {
  return new Headers({ cookie });
}

describe("lastSignInMethod", () => {
  it("reads Google", () => {
    expect(lastSignInMethod(withCookie("last-sign-in-method=google"))).toBe(
      "google",
    );
  });

  it("reads the email link as email", () => {
    expect(
      lastSignInMethod(withCookie("a=1; last-sign-in-method=magic-link; b=2")),
    ).toBe("email");
  });

  it("reads the emailed code as email", () => {
    expect(lastSignInMethod(withCookie("last-sign-in-method=email-otp"))).toBe(
      "email",
    );
  });

  it("reads a passkey", () => {
    expect(lastSignInMethod(withCookie("last-sign-in-method=passkey"))).toBe(
      "passkey",
    );
  });

  it("is null for a browser that never signed in", () => {
    expect(lastSignInMethod(new Headers())).toBeNull();
    expect(lastSignInMethod(withCookie("signed-out=1"))).toBeNull();
  });

  it.each(["siwe", "", "toString", "constructor"])(
    "is null for a method the login page has no way in for: %j",
    (value) => {
      expect(
        lastSignInMethod(withCookie(`last-sign-in-method=${value}`)),
      ).toBeNull();
    },
  );

  it("ignores a cookie whose name only starts the same", () => {
    expect(
      lastSignInMethod(withCookie("last-sign-in-method-old=google")),
    ).toBeNull();
  });
});
