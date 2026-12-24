// @vitest-environment jsdom

import { act, Component, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  signInWithEmail: vi.fn(),
  signInWithEmailCode: vi.fn(),
  signInWithGoogle: vi.fn(),
}));

const passkeys = vi.hoisted(() => ({
  signInWithPasskey: vi.fn(),
  signInWithSuggestedPasskey: vi.fn(),
}));

const oneTap = vi.hoisted(() => vi.fn());

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("../actions", () => actions);
vi.mock("./google-one-tap", () => ({ GoogleOneTap: oneTap }));
vi.mock("@/lib/auth/passkey-client", () => passkeys);
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => router,
}));

import { redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { typeInto } from "@/test/type-into";
import { LoginPageForm } from "./login-page-form";

const LIMITED = "Too many tries. Wait a few minutes and try again.";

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
  passkeys.signInWithSuggestedPasskey.mockResolvedValue(null);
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

async function submit(field: HTMLInputElement) {
  await act(async () => {
    field.form?.requestSubmit();
  });
}

async function openLoginPage({
  returnTo = "/",
  oneTapClientId = null,
}: { returnTo?: string; oneTapClientId?: string | null } = {}) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      createElement(
        RedirectBoundary,
        null,
        createElement(LoginPageForm, {
          returnTo,
          authError: undefined,
          lastSignInMethod: null,
          isPasskeyFirst: false,
          oneTapClientId,
        }),
      ),
    ),
  );
  return container;
}

async function openCodeScreen(options?: Parameters<typeof openLoginPage>[0]) {
  const container = await openLoginPage(options);
  typeInto(input("email"), "pat@example.com");
  await submit(input("email"));
  return container;
}

async function signInWith(code: string) {
  const container = await openCodeScreen();
  typeInto(input("code"), code);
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
      "That code isn't right, or it's used up. Check the email, or send a new code.",
  });

  expect(await signInWith("123456")).toBe(
    "That code isn't right, or it's used up. Check the email, or send a new code.",
  );
});

it("explains an incomplete email and marks its field, without sending", async () => {
  const container = await openLoginPage();
  expect(input("email").getAttribute("aria-invalid")).toBe("false");
  typeInto(input("email"), "pat");

  await submit(input("email"));

  expect(container.querySelector("#email-error")?.textContent).toBe(
    "Enter your full email, like you@example.com",
  );
  expect(input("email").getAttribute("aria-invalid")).toBe("true");
  expect(actions.signInWithEmail).not.toHaveBeenCalled();
});

it("says it's sending while the email goes out", async () => {
  actions.signInWithEmail.mockReturnValue(new Promise(() => {}));
  const container = await openLoginPage();
  typeInto(input("email"), "pat@example.com");

  await submit(input("email"));

  expect(buttonSaying(container, "Sending...")?.disabled).toBe(true);
});

it("says to wait on the login form when emails run out", async () => {
  actions.signInWithEmail.mockResolvedValue({ ok: false, error: LIMITED });

  const container = await openCodeScreen();

  expect(container.querySelector("#email-error")?.textContent).toBe(LIMITED);
  expect(container.querySelector("#code")).toBeNull();
});

it("says to wait on the code screen when another email is refused", async () => {
  const container = await openCodeScreen();
  actions.signInWithEmail.mockResolvedValue({ ok: false, error: LIMITED });

  await act(async () => {
    [...container.querySelectorAll("button")]
      .find((button) => button.textContent === "Send a new code")
      ?.click();
  });

  expect(container.querySelector("output")?.textContent).toBe(LIMITED);
});

it("says the sign-in failed when the action throws", async () => {
  actions.signInWithEmailCode.mockRejectedValue(new Error("network"));

  expect(await signInWith("123456")).toBe(
    "We couldn't sign you in. Please try again.",
  );
});

const REMOVED = {
  ok: false,
  error: "That passkey no longer works here. Sign in another way.",
};

async function pressPasskeyButton(container: HTMLElement) {
  const button = [...container.querySelectorAll("button")].find((candidate) =>
    candidate.textContent?.includes("Sign in with a passkey"),
  );
  if (!button) throw new Error("No passkey button");
  await act(async () => button.click());
}

function buttonSaying(container: HTMLElement, label: string) {
  return [...container.querySelectorAll("button")].find(
    (button) => button.textContent === label,
  );
}

function shownAlert(container: HTMLElement) {
  return container.querySelector("[role=alert]")?.textContent ?? null;
}

it("goes to the page asked for after the passkey button signs in", async () => {
  passkeys.signInWithPasskey.mockResolvedValue({ ok: true });
  const container = await openLoginPage({ returnTo: "/matches/5" });

  await pressPasskeyButton(container);

  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/matches/5");
  expect(shownAlert(container)).toBeNull();
});

it("goes to the page asked for after a suggested passkey signs in", async () => {
  passkeys.signInWithSuggestedPasskey.mockResolvedValue({ ok: true });

  await openLoginPage({ returnTo: "/matches/5" });

  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/matches/5");
});

it("explains a refused passkey, then suggests passkeys again", async () => {
  passkeys.signInWithPasskey.mockResolvedValue(REMOVED);
  const container = await openLoginPage();
  expect(passkeys.signInWithSuggestedPasskey).toHaveBeenCalledTimes(1);

  await pressPasskeyButton(container);

  expect(shownAlert(container)).toBe(
    `We couldn't use a passkey${REMOVED.error}`,
  );
  expect(router.replace).not.toHaveBeenCalled();
  expect(passkeys.signInWithSuggestedPasskey).toHaveBeenCalledTimes(2);
});

it("explains a refused suggestion, then suggests passkeys again", async () => {
  passkeys.signInWithSuggestedPasskey.mockResolvedValueOnce(REMOVED);

  const container = await openLoginPage();

  expect(shownAlert(container)).toContain(REMOVED.error);
  expect(passkeys.signInWithSuggestedPasskey).toHaveBeenCalledTimes(2);
});

it("suggests passkeys only while the email field shows", async () => {
  await openCodeScreen();

  expect(passkeys.signInWithSuggestedPasskey).toHaveBeenCalledTimes(1);
});

it("clears a refusal when the Player tries the passkey button again", async () => {
  passkeys.signInWithPasskey.mockResolvedValueOnce(REMOVED);
  const container = await openLoginPage();
  await pressPasskeyButton(container);
  passkeys.signInWithPasskey.mockResolvedValueOnce({ ok: true });

  await pressPasskeyButton(container);

  expect(shownAlert(container)).toBeNull();
});

it("holds the passkey button while the browser asks for one", async () => {
  let answer: (result: typeof REMOVED) => void = () => {};
  passkeys.signInWithPasskey.mockReturnValue(
    new Promise((resolve) => (answer = resolve)),
  );
  const container = await openLoginPage();

  await pressPasskeyButton(container);

  expect(buttonSaying(container, "Signing in...")?.disabled).toBe(true);
  await act(async () => answer(REMOVED));
  expect(buttonSaying(container, "Sign in with a passkey")?.disabled).toBe(
    false,
  );
});

function oneTapPrompt() {
  return <p>One Tap prompt</p>;
}

it("offers One Tap, for the page asked for", async () => {
  oneTap.mockImplementation(oneTapPrompt);

  const container = await openLoginPage({
    returnTo: "/matches/5",
    oneTapClientId: "google-client",
  });

  expect(container.textContent).toContain("One Tap prompt");
  expect(oneTap.mock.lastCall?.[0]).toMatchObject({
    clientId: "google-client",
    returnTo: "/matches/5",
  });
});

it("offers no One Tap without a Google client", async () => {
  await openLoginPage();

  expect(oneTap).not.toHaveBeenCalled();
});

it("puts One Tap away on the code screen", async () => {
  oneTap.mockImplementation(oneTapPrompt);

  const container = await openCodeScreen({ oneTapClientId: "google-client" });

  expect(container.querySelector("#code")).not.toBeNull();
  expect(container.textContent).not.toContain("One Tap prompt");
});

it("explains a One Tap refusal", async () => {
  oneTap.mockImplementation(oneTapPrompt);
  const container = await openLoginPage({ oneTapClientId: "google-client" });

  act(() =>
    oneTap.mock.lastCall?.[0].onRefused({
      title: "No account found for stranger@example.com",
      description: "Try another email.",
    }),
  );

  expect(shownAlert(container)).toContain(
    "No account found for stranger@example.com",
  );
});
