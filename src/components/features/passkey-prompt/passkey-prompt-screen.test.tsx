// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { addPasskey, hasBuiltInAuthenticator, page, refresh } = vi.hoisted(
  () => ({
    addPasskey: vi.fn(),
    hasBuiltInAuthenticator: vi.fn(),
    page: { pathname: "/" },
    refresh: vi.fn(),
  }),
);

vi.mock("@/lib/auth/passkey-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/passkey-client")>()),
  addPasskey,
  hasBuiltInAuthenticator,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => page.pathname,
  useRouter: () => ({ refresh }),
}));

import { PasskeyPromptScreen } from "./passkey-prompt-screen";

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
    root?.render(createElement(PasskeyPromptScreen, { playerId, signInId })),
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

  expect(prompt()?.textContent).toContain(
    "Next time, sign in with your face or fingerprint",
  );
});

it("stays open, with no error, until the Player acts", async () => {
  vi.useFakeTimers();
  await openApp();

  await act(async () => vi.advanceTimersByTime(60_000));

  expect(prompt()).not.toBeNull();
  expect(prompt()?.querySelector("[role=alert]")).toBeNull();
});

it("starts on the title, so a stray Enter answers nothing", async () => {
  await openApp();

  expect(document.activeElement?.textContent).toBe(
    "Next time, sign in with your face or fingerprint",
  );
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

it("shows once per sign-in", async () => {
  await openApp();
  await openApp();
  expect(prompt()).toBeNull();

  await openApp({ signInId: "second" });
  expect(prompt()).not.toBeNull();
});

async function pressNotNow() {
  await press("Not now");
}

it.each([
  { way: "Not now", decline: pressNotNow },
  { way: "Escape", decline: pressEscape },
])(
  "stops asking after three sign-ins closed with $way",
  async ({ decline }) => {
    for (const signInId of ["first", "second", "third"]) {
      await openApp({ signInId });
      expect(prompt()).not.toBeNull();
      await decline();
      expect(prompt()).toBeNull();
    }

    await openApp({ signInId: "fourth" });

    expect(prompt()).toBeNull();
    expect(addPasskey).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  },
);

it("counts each Player's answers apart on a shared device", async () => {
  for (const signInId of ["first", "second", "third"]) {
    await openApp({ signInId });
    await press("Not now");
  }

  await openApp({ playerId: "sam", signInId: "fourth" });

  expect(prompt()).not.toBeNull();
});

it("confirms until the Player continues, then never asks again", async () => {
  vi.useFakeTimers();
  addPasskey.mockResolvedValue({ ok: true, isOnThisDevice: true });
  await openApp();

  await press("Set it up");
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(prompt()?.textContent).toContain("You're all set");
  expect(document.activeElement?.textContent).toBe("You're all set");

  await press("Continue");
  expect(prompt()).toBeNull();
  expect(refresh).toHaveBeenCalledOnce();
  await openApp({ signInId: "second" });
  expect(prompt()).toBeNull();
});

it("asks again when the passkey was made on another device", async () => {
  addPasskey.mockResolvedValue({ ok: true, isOnThisDevice: false });
  for (const signInId of ["first", "second", "third"]) {
    await openApp({ signInId });
    await press("Set it up");
    await press("Continue");
  }

  await openApp({ signInId: "fourth" });

  expect(prompt()).not.toBeNull();
});

it("says the device is already set up, and never asks again", async () => {
  addPasskey.mockResolvedValue({
    ok: false,
    isAlreadyAdded: true,
    error: "This device already has a passkey for you.",
  });
  await openApp();

  await press("Set it up");
  expect(prompt()?.textContent).toContain("This device is already set up");
  await press("Continue");

  await openApp({ signInId: "second" });
  expect(prompt()).toBeNull();
});

it("shows why a passkey wasn't added, and lets the Player try again", async () => {
  addPasskey.mockResolvedValueOnce({
    ok: false,
    error: "No passkey was added.",
  });
  await openApp();
  await press("Set it up");
  expect(prompt()?.querySelector("[role=alert]")?.textContent).toBe(
    "No passkey was added.",
  );

  addPasskey.mockReturnValueOnce(new Promise(() => {}));
  await press("Set it up");

  expect(prompt()?.querySelector("[role=alert]")).toBeNull();
  expect(button("Setting up...").disabled).toBe(true);
});
