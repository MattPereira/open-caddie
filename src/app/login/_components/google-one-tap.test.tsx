// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const script = vi.hoisted(() => ({
  props: undefined as { src: string; onReady: () => void } | undefined,
}));
const router = vi.hoisted(() => ({ replace: vi.fn() }));
const signInWithGoogleToken = vi.hoisted(() => vi.fn());

vi.mock("next/script", () => ({
  default: (props: typeof script.props) => {
    script.props = props;
    return null;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/one-tap-client", () => ({ signInWithGoogleToken }));

import { GoogleOneTap } from "./google-one-tap";

const google = { initialize: vi.fn(), prompt: vi.fn(), cancel: vi.fn() };
const onRefused = vi.fn();

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("google", { accounts: { id: google } });
});

afterEach(() => {
  leaveLoginPage();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function leaveLoginPage() {
  act(() => root?.unmount());
  root = undefined;
}

function openLoginPage() {
  root = createRoot(document.createElement("div"));
  act(() =>
    root?.render(
      createElement(GoogleOneTap, {
        clientId: "google-client",
        returnTo: "/matches/5",
        onRefused,
      }),
    ),
  );
}

function scriptLoads() {
  act(() => script.props?.onReady());
}

async function tapAccount() {
  const [{ callback }] = google.initialize.mock.calls[0];
  await act(async () => callback({ credential: "google-token" }));
}

it("prompts once Google's script loads, never signing in without a tap", () => {
  openLoginPage();
  expect(script.props?.src).toBe("https://accounts.google.com/gsi/client");
  expect(google.prompt).not.toHaveBeenCalled();

  scriptLoads();

  expect(google.initialize).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      client_id: "google-client",
      auto_select: false,
      context: "signin",
      itp_support: true,
    }),
  );
  expect(google.prompt).toHaveBeenCalledExactlyOnceWith();
});

it("goes to the page asked for after a tap signs in", async () => {
  signInWithGoogleToken.mockResolvedValue({ ok: true });
  openLoginPage();
  scriptLoads();

  await tapAccount();

  expect(signInWithGoogleToken).toHaveBeenCalledExactlyOnceWith("google-token");
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/matches/5");
  expect(onRefused).not.toHaveBeenCalled();
});

it.each([
  {
    code: "AccessDenied",
    email: "stranger@example.com",
    title: "No account found for stranger@example.com",
  },
  { code: "TOO_MANY_TRIES", email: undefined, title: "Too many tries" },
  { code: "FAILED", email: undefined, title: "We couldn't sign you in" },
])("explains a refused tap: $code", async ({ code, email, title }) => {
  signInWithGoogleToken.mockResolvedValue({ ok: false, code, email });
  openLoginPage();
  scriptLoads();

  await tapAccount();

  expect(onRefused).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ title }),
  );
  expect(router.replace).not.toHaveBeenCalled();
});

it("prompts again when the login form comes back", () => {
  openLoginPage();
  scriptLoads();
  leaveLoginPage();

  openLoginPage();
  scriptLoads();

  expect(google.prompt).toHaveBeenCalledTimes(2);
});

it("closes the prompt when the visitor leaves the login form", () => {
  openLoginPage();
  scriptLoads();
  expect(google.cancel).not.toHaveBeenCalled();

  leaveLoginPage();

  expect(google.cancel).toHaveBeenCalledOnce();
});

it("shows no prompt when the script loads after the visitor has left", () => {
  openLoginPage();
  leaveLoginPage();

  scriptLoads();

  expect(google.prompt).not.toHaveBeenCalled();
});

it("leaves quietly when the script never loaded", () => {
  vi.stubGlobal("google", undefined);
  openLoginPage();

  expect(leaveLoginPage).not.toThrow();
});

it.each([
  {
    failure: "loads as something else",
    fail: () => vi.stubGlobal("google", {}),
  },
  {
    failure: "refuses to start",
    fail: () =>
      google.initialize.mockImplementation(() => {
        throw new Error("origin not allowed");
      }),
  },
  {
    failure: "refuses to prompt",
    fail: () =>
      google.prompt.mockImplementation(() => {
        throw new Error("origin not allowed");
      }),
  },
  {
    failure: "refuses to close",
    fail: () =>
      google.cancel.mockImplementation(() => {
        throw new Error("nothing to close");
      }),
  },
])("says nothing when Google's script $failure", ({ fail }) => {
  const logged = vi.spyOn(console, "error");
  fail();
  openLoginPage();

  expect(scriptLoads).not.toThrow();
  expect(leaveLoginPage).not.toThrow();
  expect(onRefused).not.toHaveBeenCalled();
  expect(logged).not.toHaveBeenCalled();
});
