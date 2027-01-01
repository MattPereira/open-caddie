// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { NewRequest } from "./new-request";

const { createAvailabilityRequest } = vi.hoisted(() => ({
  createAvailabilityRequest: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({ createAvailabilityRequest }));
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
  vi.useFakeTimers({ now: new Date(2027, 0, 5), toFake: ["Date"] });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  createAvailabilityRequest.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = () =>
  act(() =>
    root.render(
      <NewRequest
        club={{ id: 3, path: "/clubs/a" }}
        prefilledDays={["2027-01-09", "2027-01-10"]}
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

it("removes a day and adds another Saturday or Sunday, then creates the request", async () => {
  createAvailabilityRequest.mockResolvedValue({ ok: false, error: "x" });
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

  await press("Create");
  expect(createAvailabilityRequest).toHaveBeenCalledWith({
    clubId: 3,
    days: ["2027-01-09", "2027-01-10"],
  });
});

it("can't create a request with no days", async () => {
  show();
  await press("Remove Saturday, January 9");
  expect(button("Create").disabled).toBe(false);
  await press("Remove Sunday, January 10");
  expect(button("Create").disabled).toBe(true);
  expect(text()).toContain("Pick at least one day.");
});

it("keeps the days to fix when the request itself is refused", async () => {
  createAvailabilityRequest.mockResolvedValue({
    ok: false,
    error: "Pick at least one day.",
  });
  show();
  await press("Create");
  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Pick at least one day.",
  );
  expect(removable()).toHaveLength(2);
});

it("warns before creating again when the request's fate is unknown", async () => {
  createAvailabilityRequest.mockRejectedValue(new Error("offline"));
  show();
  await press("Create");
  expect(document.querySelector("[role=alert]")?.textContent).toMatch(
    /^Something went wrong\. Your request may have been created already/,
  );
});
