// @vitest-environment jsdom

import { act, Component, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  signInWithEmail: vi.fn(),
  signInWithEmailCode: vi.fn(),
  signInWithGoogle: vi.fn(),
}));

vi.mock("../actions", () => actions);

import { redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { LoginPageForm } from "./login-page-form";

let root: Root | undefined;
let caught: unknown;

class RedirectBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    caught = error;
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  actions.signInWithEmail.mockResolvedValue({ ok: true });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  caught = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function input(id: string) {
  const field = document.getElementById(id);
  if (!(field instanceof HTMLInputElement)) throw new Error(`No #${id}`);
  return field;
}

function type(field: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  setValue?.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

async function submit(field: HTMLInputElement) {
  await act(async () => {
    field.form?.requestSubmit();
  });
}

async function openCodeScreen() {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(
      createElement(
        RedirectBoundary,
        null,
        createElement(LoginPageForm, {
          returnTo: "/",
          authError: undefined,
          lastSignInMethod: null,
        }),
      ),
    ),
  );
  act(() => type(input("email"), "pat@example.com"));
  await submit(input("email"));
  return container;
}

async function signInWith(code: string) {
  const container = await openCodeScreen();
  act(() => type(input("code"), code));
  await submit(input("code"));
  return container.querySelector("#code-error")?.textContent ?? "";
}

it("hands a right code's redirect on to Next rather than showing it as an error", async () => {
  actions.signInWithEmailCode.mockImplementation(async () => redirect("/"));

  await signInWith("123456");

  expect(isRedirectError(caught)).toBe(true);
});

it("shows the code's refusal on the code screen", async () => {
  actions.signInWithEmailCode.mockResolvedValue({
    ok: false,
    error:
      "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
  });

  expect(await signInWith("123456")).toBe(
    "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
  );
});

it("says the sign-in failed when the action throws", async () => {
  actions.signInWithEmailCode.mockRejectedValue(new Error("network"));

  expect(await signInWith("123456")).toBe(
    "We couldn't sign you in. Please try again.",
  );
});
