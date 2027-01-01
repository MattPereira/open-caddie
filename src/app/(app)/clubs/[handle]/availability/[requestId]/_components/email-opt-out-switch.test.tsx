// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { EmailOptOutSwitch } from "./email-opt-out-switch";

const { setAvailabilityEmailOptOut } = vi.hoisted(() => ({
  setAvailabilityEmailOptOut: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({ setAvailabilityEmailOptOut }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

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

const show = ({ hasOptedOut = false } = {}) =>
  act(() =>
    root.render(
      <EmailOptOutSwitch
        clubId={3}
        player={{ playerId: "ron", hasOptedOut }}
      />,
    ),
  );
const optOutSwitch = () =>
  required(document.querySelector<HTMLElement>("[role=switch]"), "switch");
const isOn = () => optOutSwitch().ariaChecked === "true";
const alert = () => document.querySelector("[role=alert]")?.textContent;
const press = () => act(async () => optOutSwitch().click());

it("is labelled by what it stops", () => {
  show();
  expect(document.querySelector("label")?.htmlFor).toBe(optOutSwitch().id);
  expect(document.querySelector("label")?.textContent).toBe(
    "Don't email about Availability",
  );
});

it.each([true, false])("saves at once when switched to %s", async (chosen) => {
  let finish = (_result: { ok: true }) => {};
  setAvailabilityEmailOptOut.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  show({ hasOptedOut: !chosen });
  await press();
  expect(setAvailabilityEmailOptOut).toHaveBeenCalledExactlyOnceWith({
    clubId: 3,
    playerId: "ron",
    hasOptedOut: chosen,
  });
  expect(isOn()).toBe(chosen);

  await act(async () => {
    finish({ ok: true });
    show({ hasOptedOut: chosen });
  });
  expect(isOn()).toBe(chosen);
  expect(alert()).toBeUndefined();
});

it("goes back and says why when the change is refused", async () => {
  setAvailabilityEmailOptOut.mockResolvedValue({
    ok: false,
    error: "Only Platform Admins.",
  });
  show();
  await press();
  expect(isOn()).toBe(false);
  expect(alert()).toBe("Only Platform Admins.");
});

it("goes back with a message when saving fails, and clears it on the next try", async () => {
  setAvailabilityEmailOptOut.mockRejectedValue(new Error("offline"));
  show();
  await press();
  expect(isOn()).toBe(false);
  expect(alert()).toBe("We couldn't save that. Please try again.");

  setAvailabilityEmailOptOut.mockReturnValue(new Promise(() => {}));
  await press();
  expect(isOn()).toBe(true);
  expect(alert()).toBeUndefined();
});
