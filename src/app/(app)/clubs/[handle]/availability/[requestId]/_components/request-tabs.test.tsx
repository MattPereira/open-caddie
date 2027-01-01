// @vitest-environment jsdom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { RequestTabs } from "./request-tabs";

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    usePathname: () => "/request",
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(
          (notify) => {
            const timer = setInterval(notify, 1);
            return () => clearInterval(timer);
          },
          () => window.location.search,
        ),
      ),
  };
});

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function Picks() {
  const [count, setCount] = useState(0);
  return (
    <button id="picks" onClick={() => setCount(count + 1)}>
      {count} picked
    </button>
  );
}

const showAt = (path: string) => {
  window.history.replaceState(null, "", path);
  act(() =>
    root.render(
      <RequestTabs
        tabs={[
          {
            value: "days",
            label: "Days",
            content: <Picks />,
            keepsUnsavedWork: true,
          },
          { value: "players", label: "Players", content: <p>Everyone</p> },
        ]}
      />,
    ),
  );
};
const openTab = () =>
  document.querySelector('[role=tab][aria-selected="true"]')?.textContent;
const switchTo = (name: string) =>
  act(async () => {
    required(
      [...document.querySelectorAll("[role=tab]")].find(
        (tab) => tab.textContent === name,
      ),
      name,
    ).dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
const picks = () =>
  required(document.querySelector<HTMLElement>("#picks"), "picks");

it("opens on the first tab", () => {
  showAt("/request");
  expect(openTab()).toBe("Days");
});

it("opens on another tab when the address says so", () => {
  showAt("/request?tab=players");
  expect(openTab()).toBe("Players");
});

it("keeps unsaved picks while looking at Players", async () => {
  showAt("/request");
  act(() => picks().click());
  await switchTo("Players");
  expect(openTab()).toBe("Players");
  expect(document.body.textContent).toContain("Everyone");
  await switchTo("Days");
  expect(openTab()).toBe("Days");
  expect(picks().textContent).toBe("1 picked");
});

it("shows no tabs when there's only one", () => {
  act(() =>
    root.render(
      <RequestTabs
        tabs={[{ value: "players", label: "Players", content: <p>Alone</p> }]}
      />,
    ),
  );
  expect(document.body.textContent).toBe("Alone");
});
