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
    }),
  );
  return {
    marks: html.split("Last used").length - 1,
    emailForm: html.slice(0, html.indexOf("Sign in with Google")),
    googleButton: html.slice(html.lastIndexOf("<button")),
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

  it("shows no mark to a browser that has never signed in", () => {
    expect(render(null).marks).toBe(0);
  });
});
