// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import type { AskedPlayer } from "@/modules/availability/server";
import { AskedPlayersPanel } from "./asked-players-panel";

const { setAvailabilityEmailOptOut } = vi.hoisted(() => ({
  setAvailabilityEmailOptOut: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({ setAvailabilityEmailOptOut }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

const asked = (
  name: string,
  overrides: Partial<AskedPlayer> = {},
): AskedPlayer => ({
  playerId: name.toLowerCase(),
  name,
  hasAnswered: false,
  canPlayDays: [],
  isEmailed: true,
  hasOptedOut: false,
  ...overrides,
});

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  setAvailabilityEmailOptOut.mockReset();
  vi.unstubAllGlobals();
});

const show = (...players: AskedPlayer[]) =>
  act(() =>
    root.render(
      <AskedPlayersPanel
        id="asked-players"
        clubId={3}
        requestPath="/clubs/a/availability/7"
        players={players}
      />,
    ),
  );
const heading = () => document.querySelector("h2")?.textContent;
const optOutSwitch = () =>
  required(document.querySelector<HTMLElement>("[role=switch]"), "switch");
const isOn = () => optOutSwitch().ariaChecked === "true";
const alert = () => document.querySelector("[role=alert]")?.textContent;
const press = () => act(async () => optOutSwitch().click());

it("shows each Player's status and links to answering for them", () => {
  show(
    asked("Ron"),
    asked("Zoe", { isEmailed: false }),
    asked("Al", { hasAnswered: true, isEmailed: false }),
  );
  expect(heading()).toBe("2 haven't answered");
  const rows = [...document.querySelectorAll("li")];
  expect(
    rows.map((row) =>
      [...row.querySelectorAll("p")].map((p) => p.textContent).join(": "),
    ),
  ).toEqual([
    "Ron: Hasn't answered",
    "Zoe: Hasn't answered, not\u00a0emailed",
    "Al: Answered",
  ]);
  expect(
    rows.map((row) => row.querySelector("a")?.getAttribute("href")),
  ).toEqual([
    "/clubs/a/availability/7/players/ron",
    "/clubs/a/availability/7/players/zoe",
    "/clubs/a/availability/7/players/al",
  ]);
});

it("names the Player in each control's label", () => {
  const labelledBy = (element: Element | null) =>
    element
      ?.getAttribute("aria-labelledby")
      ?.split(" ")
      .map((id) => document.getElementById(id)?.textContent)
      .join(" ");
  show(asked("Ron"));
  expect(labelledBy(document.querySelector("section"))).toBe(
    "1 hasn't answered",
  );
  expect(labelledBy(optOutSwitch())).toBe("Don't email about Availability Ron");
  expect(document.querySelector("a")?.ariaLabel).toBe("Answer for them: Ron");
});

it("says one Player hasn't answered", () => {
  show(asked("Ron"));
  expect(heading()).toBe("1 hasn't answered");
});

it.each([true, false])("saves at once when switched to %s", async (chosen) => {
  let finish = (_result: { ok: true }) => {};
  setAvailabilityEmailOptOut.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  show(asked("Ron", { hasOptedOut: !chosen }));
  await press();
  expect(setAvailabilityEmailOptOut).toHaveBeenCalledExactlyOnceWith({
    clubId: 3,
    playerId: "ron",
    hasOptedOut: chosen,
  });
  expect(isOn()).toBe(chosen);

  await act(async () => {
    finish({ ok: true });
    show(asked("Ron", { hasOptedOut: chosen }));
  });
  expect(isOn()).toBe(chosen);
  expect(alert()).toBeUndefined();
});

it("goes back and says why when the change is refused", async () => {
  setAvailabilityEmailOptOut.mockResolvedValue({
    ok: false,
    error: "Only Platform Admins.",
  });
  show(asked("Ron"));
  await press();
  expect(isOn()).toBe(false);
  expect(alert()).toBe("Only Platform Admins.");
});

it("goes back with a message when saving fails, and clears it on the next try", async () => {
  setAvailabilityEmailOptOut.mockRejectedValue(new Error("offline"));
  show(asked("Ron"));
  await press();
  expect(isOn()).toBe(false);
  expect(alert()).toBe("We couldn't save that. Please try again.");

  setAvailabilityEmailOptOut.mockReturnValue(new Promise(() => {}));
  await press();
  expect(isOn()).toBe(true);
  expect(alert()).toBeUndefined();
});
