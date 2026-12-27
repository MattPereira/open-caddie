// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { DateCalendar } from "./date-calendar";

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ now: new Date(2026, 11, 27) });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("reaches next January from December", () => {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  const onSelect = vi.fn();
  act(() =>
    root?.render(
      createElement(DateCalendar, { selected: undefined, onSelect }),
    ),
  );

  const next = container.querySelector<HTMLButtonElement>(".rdp-button_next");
  act(() => next?.click());
  const day = [
    ...container.querySelectorAll<HTMLButtonElement>("td button"),
  ].find((button) => button.textContent === "15");
  act(() => day?.click());

  expect(onSelect.mock.calls[0]?.[0]).toEqual(new Date(2027, 0, 15));
});
