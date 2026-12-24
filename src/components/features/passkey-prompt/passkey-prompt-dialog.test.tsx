// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { addPasskey, hasBuiltInAuthenticator, page } = vi.hoisted(() => ({
  addPasskey: vi.fn(),
  hasBuiltInAuthenticator: vi.fn(),
  page: { pathname: "/" },
}));

vi.mock("@/lib/auth/passkey-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/passkey-client")>()),
  addPasskey,
  hasBuiltInAuthenticator,
}));
vi.mock("next/navigation", () => ({ usePathname: () => page.pathname }));

import { PasskeyPromptDialog } from "./passkey-prompt-dialog";

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  stubDeviceStorage();
  hasBuiltInAuthenticator.mockResolvedValue(true);
  page.pathname = "/";
});

afterEach(() => {
  leaveApp();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function stubDeviceStorage() {
  const entries = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  });
}

function leaveApp() {
  act(() => root?.unmount());
  root = undefined;
}

type Visit = { playerId?: string; signInId?: string };

async function render({ playerId = "pat", signInId = "first" }: Visit = {}) {
  await act(async () =>
    root?.render(createElement(PasskeyPromptDialog, { playerId, signInId })),
  );
}

async function openApp(visit: Visit = {}) {
  leaveApp();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await render(visit);
}

function prompt() {
  return document.querySelector("[role=dialog]");
}

function button(label: string) {
  const found = [...document.querySelectorAll("button")].find(
    ({ textContent }) => textContent === label,
  );
  if (!found) throw new Error(`No "${label}" button`);
  return found;
}

async function press(label: string) {
  await act(async () => button(label).click());
}

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
}

it("offers a passkey on the first page after signing in", async () => {
  await openApp();

  expect(prompt()?.textContent).toContain("Sign in faster next time");
  expect(prompt()?.textContent).toContain(
    "Use your face, fingerprint or screen lock instead of waiting for an email.",
  );
});

it("stays open, with no error, until the Player acts", async () => {
  vi.useFakeTimers();
  await openApp();

  await act(async () => vi.advanceTimersByTime(60_000));

  expect(prompt()).not.toBeNull();
  expect(prompt()?.querySelector("[role=alert]")).toBeNull();
});

it("starts on Add a passkey, so a stray Enter can't turn the prompt off", async () => {
  await openApp();

  expect(document.activeElement).toBe(button("Add a passkey"));
});

it("offers nothing on a device with no built-in authenticator", async () => {
  hasBuiltInAuthenticator.mockResolvedValue(false);

  await openApp();

  expect(prompt()).toBeNull();
});

it("waits for the first page after onboarding", async () => {
  page.pathname = "/onboarding";
  await openApp();
  expect(prompt()).toBeNull();

  page.pathname = "/";
  await render();

  expect(prompt()).not.toBeNull();
});

it("stays away from onboarding when the device answers late", async () => {
  let answer: (isAvailable: boolean) => void = () => {};
  hasBuiltInAuthenticator.mockReturnValueOnce(
    new Promise((resolve) => (answer = resolve)),
  );
  await openApp();
  page.pathname = "/onboarding";
  await render();

  await act(async () => answer(true));

  expect(prompt()).toBeNull();
});

it("shows once per sign-in when closed with no answer", async () => {
  await openApp();
  await pressEscape();
  expect(prompt()).toBeNull();

  page.pathname = "/players";
  await render();
  expect(prompt()).toBeNull();
  await openApp();
  expect(prompt()).toBeNull();

  await openApp({ signInId: "second" });
  expect(prompt()).not.toBeNull();
});

it("remembers Not now on this device", async () => {
  await openApp();
  await press("Not now");
  expect(prompt()).toBeNull();
  expect(addPasskey).not.toHaveBeenCalled();

  await openApp({ signInId: "second" });

  expect(prompt()).toBeNull();
});

it("still asks another Player who signs in on the same device", async () => {
  await openApp();
  await press("Not now");

  await openApp({ playerId: "sam", signInId: "second" });

  expect(prompt()).not.toBeNull();
});

it("confirms an added passkey, closes, and remembers it", async () => {
  vi.useFakeTimers();
  addPasskey.mockResolvedValue({ ok: true });
  await openApp();

  await press("Add a passkey");
  expect(prompt()?.textContent).toContain("Passkey added");

  await act(async () => vi.advanceTimersByTime(2500));
  expect(prompt()).toBeNull();
  await openApp({ signInId: "second" });
  expect(prompt()).toBeNull();
});

it("says the device already has a passkey, and remembers it", async () => {
  addPasskey.mockResolvedValue({
    ok: false,
    error: "This device already has a passkey for you.",
  });
  await openApp();

  await press("Add a passkey");
  expect(prompt()?.querySelector("[role=alert]")?.textContent).toBe(
    "This device already has a passkey for you.",
  );
  await press("Done");
  expect(prompt()).toBeNull();

  await openApp({ signInId: "second" });
  expect(prompt()).toBeNull();
});

it("shows why a passkey wasn't added, and lets the Player try again", async () => {
  addPasskey.mockResolvedValueOnce({
    ok: false,
    error: "No passkey was added.",
  });
  await openApp();
  await press("Add a passkey");
  expect(prompt()?.querySelector("[role=alert]")?.textContent).toBe(
    "No passkey was added.",
  );

  addPasskey.mockReturnValueOnce(new Promise(() => {}));
  await press("Add a passkey");

  expect(prompt()?.querySelector("[role=alert]")).toBeNull();
  expect(button("Adding...").disabled).toBe(true);
});

it("asks again at the next sign-in when adding failed", async () => {
  addPasskey.mockResolvedValue({ ok: false, error: "No passkey was added." });
  await openApp();
  await press("Add a passkey");
  await pressEscape();

  await openApp({ signInId: "second" });

  expect(prompt()).not.toBeNull();
});
