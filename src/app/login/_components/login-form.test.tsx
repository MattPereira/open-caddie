import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SignInMethod } from "@/lib/auth/last-sign-in-method";
import { LoginForm } from "./login-form";

function render(lastSignInMethod: SignInMethod | null) {
  const html = renderToStaticMarkup(
    createElement(LoginForm, {
      defaultEmail: "",
      lastSignInMethod,
      onSendLink: async () => ({ ok: true as const }),
      onGoogleSignIn: async () => {},
      onPasskeySignIn: () => {},
      isPasskeyPending: false,
    }),
  );
  const passkeyButtonAt = html.lastIndexOf("<button");
  return {
    marks: html.split("Last used").length - 1,
    emailForm: html.slice(0, html.indexOf("Sign in with Google")),
    googleButton: html.slice(
      html.lastIndexOf("<button", passkeyButtonAt - 1),
      passkeyButtonAt,
    ),
    passkeyButton: html.slice(passkeyButtonAt),
  };
}

describe("LoginForm", () => {
  it("marks the email field when the Player last signed in with an email link", () => {
    const { marks, emailForm } = render("email");

    expect(marks).toBe(1);
    expect(emailForm).toContain("Last used");
  });

  it("marks the Google button when the Player last signed in with Google", () => {
    const { marks, googleButton } = render("google");

    expect(marks).toBe(1);
    expect(googleButton).toContain("Last used");
  });

  it("marks the passkey button when the Player last signed in with a passkey", () => {
    const { marks, passkeyButton } = render("passkey");

    expect(marks).toBe(1);
    expect(passkeyButton).toContain("Sign in with a passkey");
    expect(passkeyButton).toContain("Last used");
  });

  it("lets the browser suggest a passkey in the email field", () => {
    expect(render(null).emailForm).toContain('autoComplete="email webauthn"');
  });

  it("shows no mark to a browser that has never signed in", () => {
    expect(render(null).marks).toBe(0);
  });
});
