// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { useRefreshOnReturn } from "./use-refresh-on-return";

let root: Root | undefined;
let visibility: DocumentVisibilityState = "visible";
function Probe() {
  const refreshOnReturn = useRefreshOnReturn();
  return (
    <button type="button" onClick={refreshOnReturn}>
      Open elsewhere
    </button>
  );
}

const armRefresh = () => act(() => document.querySelector("button")?.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visibility,
  );
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Probe />));
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  refresh.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

const focusWindow = () =>
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });

it("doesn't refresh until it is armed", () => {
  setVisibility("hidden");
  setVisibility("visible");
  focusWindow();

  expect(refresh).not.toHaveBeenCalled();
});

it("refreshes once when the tab is shown again", () => {
  armRefresh();
  setVisibility("hidden");
  expect(refresh).not.toHaveBeenCalled();

  setVisibility("visible");
  expect(refresh).toHaveBeenCalledOnce();

  focusWindow();
  setVisibility("hidden");
  setVisibility("visible");
  expect(refresh).toHaveBeenCalledOnce();
});

it("refreshes when the window gets focus back", () => {
  armRefresh();

  focusWindow();

  expect(refresh).toHaveBeenCalledOnce();
});

it("ignores focus while the tab is hidden", () => {
  armRefresh();
  visibility = "hidden";

  focusWindow();

  expect(refresh).not.toHaveBeenCalled();
});

it("refreshes once however often it is armed", () => {
  armRefresh();
  armRefresh();

  focusWindow();

  expect(refresh).toHaveBeenCalledOnce();
});

it("stops waiting once unmounted", () => {
  armRefresh();
  act(() => root?.unmount());
  root = undefined;

  focusWindow();

  expect(refresh).not.toHaveBeenCalled();
});
