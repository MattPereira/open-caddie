// @vitest-environment jsdom

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SignInMethod } from "@/lib/auth/last-sign-in-method";
import { LoginForm } from "./login-form";

function render(
  lastSignInMethod: SignInMethod | null,
  { isPasskeyFirst = false } = {},
) {
  document.body.innerHTML = renderToStaticMarkup(
    createElement(LoginForm, {
      defaultEmail: "",
      lastSignInMethod,
      isPasskeyFirst,
      onSendLink: async () => ({ ok: true as const }),
      onGoogleSignIn: async () => {},
      onPasskeySignIn: () => {},
      isPasskeyPending: false,
    }),
  );
  const buttons = [...document.querySelectorAll("button")];
  return {
    labels: buttons.map(({ textContent }) =>
      textContent.replace("Last used", ""),
    ),
    variants: buttons.map(({ dataset }) => dataset.variant),
    marked: buttons
      .filter(({ textContent }) => textContent.includes("Last used"))
      .map(({ textContent }) => textContent.replace("Last used", "")),
  };
}

describe("LoginForm", () => {
  it("leads with Google on a device with no known passkey", () => {
    const { labels, variants } = render(null);

    expect(labels).toEqual([
      "Sign in with Google",
      "Sign in with a passkey",
      "Email me a code",
    ]);
    expect(variants).toEqual(["default", "outline", "outline"]);
  });

  it("leads with the passkey on a device that has one", () => {
    const { labels, variants } = render(null, { isPasskeyFirst: true });

    expect(labels).toEqual([
      "Sign in with a passkey",
      "Sign in with Google",
      "Email me a code",
    ]);
    expect(variants).toEqual(["default", "outline", "outline"]);
  });

  it.each([
    { method: "email", label: "Email me a code" },
    { method: "google", label: "Sign in with Google" },
    { method: "passkey", label: "Sign in with a passkey" },
  ] as const)(
    "marks only the $method button as last used, in either order",
    ({ method, label }) => {
      expect(render(method).marked).toEqual([label]);
      expect(render(method, { isPasskeyFirst: true }).marked).toEqual([label]);
    },
  );

  it.each([false, true])(
    "lets the browser suggest a passkey in the labelled email field (passkey first: %s)",
    (isPasskeyFirst) => {
      render(null, { isPasskeyFirst });

      const field = document.querySelector("input");
      expect(field?.getAttribute("autocomplete")).toBe("email webauthn");
      expect(field?.labels?.[0]?.textContent).toBe("Email address");
    },
  );

  it("shows no mark to a browser that has never signed in", () => {
    expect(render(null).marked).toEqual([]);
  });
});
