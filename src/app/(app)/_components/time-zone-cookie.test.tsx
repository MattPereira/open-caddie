// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { TimeZoneCookie } from "./time-zone-cookie";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    timeZone: "America/Los_Angeles",
  } as Intl.ResolvedDateTimeFormatOptions);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.cookie = "time-zone=; max-age=0; path=/";
  refresh.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mount() {
  root = createRoot(document.createElement("div"));
  act(() => root?.render(createElement(TimeZoneCookie)));
}

it("stores the browser's timezone in a cookie for a year and refreshes the page", () => {
  const set = vi.spyOn(document, "cookie", "set");

  mount();

  expect(set).toHaveBeenCalledWith(
    "time-zone=America/Los_Angeles; path=/; max-age=31536000; samesite=lax",
  );
  expect(refresh).toHaveBeenCalledOnce();
});

it("replaces a stale timezone and refreshes the page", () => {
  document.cookie = "time-zone=Asia/Tokyo; path=/";

  mount();

  expect(document.cookie).toBe("time-zone=America/Los_Angeles");
  expect(refresh).toHaveBeenCalledOnce();
});

it("leaves the page alone when the cookie already holds the browser's timezone", () => {
  document.cookie = "other=1; path=/";
  document.cookie = "time-zone=America/Los_Angeles; path=/";

  const before = document.cookie;

  mount();

  expect(document.cookie).toBe(before);
  expect(refresh).not.toHaveBeenCalled();
  document.cookie = "other=; max-age=0; path=/";
});
