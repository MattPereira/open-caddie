// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { typeInto } from "@/test/type-into";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { CourseOptions } from "./course-options";

const onSelect = vi.fn();
const courses = [
  ["bethpage-black", "Bethpage Black"],
  ["grays-crossing", "Gray's Crossing"],
  ["pebble-beach", "Pebble Beach Golf Links"],
].map(([handle, name]) => ({
  handle,
  name,
  tees: [],
  rating: "0",
  slope: 0,
  imgUrl: null,
}));

let root: Root | undefined;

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
  Element.prototype.scrollIntoView = vi.fn();
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  renderOptions({ canCreate: false });
});

function renderOptions({ canCreate }: { canCreate: boolean }) {
  act(() =>
    root?.render(
      <CourseOptions
        courses={courses}
        value=""
        onSelect={onSelect}
        canCreate={canCreate}
      />,
    ),
  );
}

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  onSelect.mockReset();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

function searchInput() {
  const input = document.querySelector("input");
  if (!input) throw new Error("CourseOptions rendered no search");
  return input;
}

const clearButton = () =>
  document.querySelector<HTMLElement>("[aria-label='Clear search']");
const names = () =>
  [...document.querySelectorAll("[role=option] .font-medium")].map(
    (name) => name.textContent,
  );

it.each([
  ["pebble", ["Pebble Beach Golf Links"]],
  ["LINKS beach", ["Pebble Beach Golf Links"]],
  ["grays", ["Gray's Crossing"]],
  ["be", ["Bethpage Black", "Pebble Beach Golf Links"]],
  ["pebble black", []],
])("searches for %j by every word", (query, expected) => {
  typeInto(searchInput(), query);

  expect(names()).toEqual(expected);
});

it("clears the search and returns to it", () => {
  expect(clearButton()).toBeNull();
  typeInto(searchInput(), "pebble");

  act(() => clearButton()?.click());

  expect(searchInput().value).toBe("");
  expect(document.activeElement).toBe(searchInput());
  expect(names()).toHaveLength(3);
});

it("doesn't choose a Course when Enter is pressed on the clear button", () => {
  typeInto(searchInput(), "pebble");
  const press = (target: HTMLElement | null) =>
    act(() => {
      target?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });

  press(clearButton());
  expect(onSelect).not.toHaveBeenCalled();

  press(searchInput());
  expect(onSelect).toHaveBeenCalledOnce();
});

const emptyState = () =>
  document.querySelector<HTMLElement>("[data-slot=command-empty]");
const emptyStateClear = () =>
  [...(emptyState()?.querySelectorAll("button") ?? [])].find(
    (button) => button.textContent === "Clear search",
  );
const newCourseLink = () =>
  emptyState()?.querySelector<HTMLAnchorElement>("a[href='/courses/new']");

it("names the search that matched no Courses", () => {
  typeInto(searchInput(), "augusta national");

  expect(emptyState()?.querySelector("p")?.textContent).toBe(
    "No Courses match \u201caugusta national\u201d.",
  );
});

it("clears an empty search from its empty state and returns to the search", () => {
  typeInto(searchInput(), "augusta");

  act(() => emptyStateClear()?.click());

  expect(searchInput().value).toBe("");
  expect(document.activeElement).toBe(searchInput());
  expect(emptyState()).toBeNull();
  expect(names()).toHaveLength(3);
});

it("doesn't let Enter on the empty state's buttons reach the Course list", () => {
  renderOptions({ canCreate: true });
  typeInto(searchInput(), "augusta");
  const enter = new KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
  });

  act(() => {
    newCourseLink()?.dispatchEvent(enter);
  });

  expect(enter.defaultPrevented).toBe(false);
});

it("offers a Player who can't create Courses no New Course link", () => {
  typeInto(searchInput(), "augusta");

  expect(emptyStateClear()).toBeDefined();
  expect(newCourseLink()).toBeNull();
});

it("offers a Player who can create Courses a New Course link in a new tab", () => {
  renderOptions({ canCreate: true });
  typeInto(searchInput(), "augusta");

  const link = newCourseLink();
  expect(link?.textContent).toBe("New Course");
  expect(link?.target).toBe("_blank");
  expect(link?.rel).toBe("noopener");
});

it("refreshes the Courses when the Player comes back from the New Course tab", () => {
  renderOptions({ canCreate: true });
  typeInto(searchInput(), "augusta");
  const link = newCourseLink();
  link?.addEventListener("click", (event) => event.preventDefault());

  act(() => link?.click());
  expect(refresh).not.toHaveBeenCalled();

  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(refresh).toHaveBeenCalledOnce();
});
