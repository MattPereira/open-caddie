// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useAppSearchParams } from "./use-app-search-params";

const navigation = vi.hoisted(() => ({
  pathname: "/clubs/a",
  search: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

type AppSearchParamsResult = ReturnType<typeof useAppSearchParams>;

let root: Root | undefined;

function HookHost({
  onRender,
}: {
  onRender: (hookResult: AppSearchParamsResult) => void;
}) {
  onRender(useAppSearchParams());
  return null;
}

function mount() {
  root ??= createRoot(document.createElement("div"));
  let result: AppSearchParamsResult | undefined;
  act(() =>
    root?.render(
      createElement(HookHost, {
        onRender: (hookResult) => {
          result = hookResult;
        },
      }),
    ),
  );
  if (!result) throw new Error("hook did not render");
  return result;
}

beforeEach(() => {
  navigation.pathname = "/clubs/a";
  navigation.search = "";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  vi.unstubAllGlobals();
});

it("reads a param from the URL", () => {
  navigation.search = "season=3&season=4";

  expect(mount().get("season")).toBe("3");
});

it("reads a missing param as undefined", () => {
  navigation.search = "";

  expect(mount().get("tab")).toBeUndefined();
});

it("builds the current path with the given params changed and the others kept", () => {
  navigation.search = "season=1&tab=skins";

  expect(mount().pathWith({ season: "2" })).toBe("/clubs/a?season=2&tab=skins");
});

it("follows the URL when it changes", () => {
  navigation.search = "tab=match";
  mount();

  navigation.pathname = "/matches/7";
  navigation.search = "tab=rounds";
  const result = mount();

  expect(result.get("tab")).toBe("rounds");
  expect(result.pathWith({})).toBe("/matches/7?tab=rounds");
});
