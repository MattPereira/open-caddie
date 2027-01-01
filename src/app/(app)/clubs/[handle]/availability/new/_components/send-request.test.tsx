// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { SendRequest } from "./send-request";

const actions = vi.hoisted(() => ({
  sendAvailabilityRequest: vi.fn(),
  emailPlayersNotYetEmailed: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => actions);
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

const savedRequest = { id: 7, path: "/clubs/a/availability/7" };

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
  vi.useFakeTimers({ now: new Date(2027, 0, 5), toFake: ["Date"] });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  for (const action of Object.values(actions)) action.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (counts = {}) =>
  act(() =>
    root.render(
      <SendRequest
        club={{ id: 3, name: "Aces", path: "/clubs/a" }}
        plan={{
          days: ["2027-01-09", "2027-01-10"],
          emailedCount: 14,
          optedOutCount: 0,
          noEmailCount: 0,
          ...counts,
        }}
        today="2027-01-05"
      />,
    ),
  );
const button = (name: string) =>
  required(
    [...document.querySelectorAll("button")].find(
      (b) => (b.ariaLabel ?? b.textContent) === name,
    ),
    name,
  );
const press = (name: string) => act(async () => button(name).click());
const removable = () =>
  [...document.querySelectorAll("button")].flatMap(
    (b) => b.ariaLabel?.match(/^Remove (.*)$/)?.[1] ?? [],
  );
const text = () => document.body.textContent;
const calendarDay = (day: string) =>
  required(
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        "td:not([data-outside]) button",
      ),
    ].find((b) => b.textContent === day),
    `day ${day}`,
  );

it("says how many will be emailed, and who won't be and why", () => {
  show();
  expect(text()).toContain("14 Players will be emailed.");
  expect(text()).not.toContain("won't be");
  show({ emailedCount: 1, optedOutCount: 2, noEmailCount: 1 });
  expect(text()).toContain("1 Player will be emailed.");
  expect(text()).toContain("3 won't be: 2 opted out, 1 has no email.");
  show({ noEmailCount: 2 });
  expect(text()).toContain("2 won't be: 2 have no email.");
});

it("removes a day and adds another Saturday or Sunday, then sends them", async () => {
  actions.sendAvailabilityRequest.mockResolvedValue({ ok: false, error: "x" });
  show();
  expect(text()).toContain("Jan 9");
  await press("Remove Saturday, January 9");
  expect(removable()).toEqual(["Sunday, January 10"]);

  await press("Add a day");
  expect(["3", "10", "11"].map((day) => calendarDay(day).disabled)).toEqual([
    true,
    true,
    true,
  ]);
  await act(async () => calendarDay("9").click());
  expect(removable()).toEqual(["Saturday, January 9", "Sunday, January 10"]);

  await press("Send");
  expect(actions.sendAvailabilityRequest).toHaveBeenCalledWith({
    clubId: 3,
    days: ["2027-01-09", "2027-01-10"],
  });
});

it("keeps the days to fix when the request itself is refused", async () => {
  actions.sendAvailabilityRequest.mockResolvedValue({
    ok: false,
    error: "Pick at least one day.",
  });
  show();
  await press("Send");
  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Pick at least one day.",
  );
  expect(removable()).toHaveLength(2);
});

it("shows Resend's error and tries again for the saved request", async () => {
  actions.sendAvailabilityRequest.mockResolvedValue({
    ok: false,
    error: "Resend's error: quota",
    savedRequest,
  });
  actions.emailPlayersNotYetEmailed.mockResolvedValue({
    ok: false,
    error: "Resend's error: still over",
    savedRequest,
  });
  show();
  await press("Send");
  expect(document.querySelector("[role=alert]")?.textContent).toContain(
    "Resend's error: quota",
  );
  expect(removable()).toEqual([]);
  expect(document.querySelector("a")?.getAttribute("href")).toBe(
    savedRequest.path,
  );

  await press("Try again");
  expect(actions.emailPlayersNotYetEmailed).toHaveBeenCalledWith(7);
  expect(text()).toContain("Resend's error: still over");
  expect(actions.sendAvailabilityRequest).toHaveBeenCalledTimes(1);
});

it("warns before sending again when the request's fate is unknown", async () => {
  actions.sendAvailabilityRequest.mockRejectedValue(new Error("offline"));
  show();
  await press("Send");
  expect(document.querySelector("[role=alert]")?.textContent).toMatch(
    /^Something went wrong\. Some Players may have been emailed already/,
  );
});
