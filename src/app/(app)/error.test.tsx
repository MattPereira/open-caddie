// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { recentClientErrors } from "@/modules/bug-reports/client";
import AppError from "./error";

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function render(error: unknown) {
  const retry = vi.fn();
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(createElement(AppError, { error, retry, reset: vi.fn() })),
  );
  return retry;
}

it("retries when Try again is clicked", () => {
  const retry = render(new Error("render failed"));
  const button = document.querySelector("button");

  expect(button?.textContent).toBe("Try again");
  expect(retry).not.toHaveBeenCalled();
  act(() => button?.click());

  expect(retry).toHaveBeenCalledOnce();
});

it("shows the error's digest and records it for a bug report", () => {
  render(Object.assign(new Error("render failed"), { digest: "123" }));

  expect(document.body.textContent).toContain("Error 123");
  expect(recentClientErrors().at(-1)).toMatchObject({
    kind: "boundary",
    digest: "123",
  });
});

it("records the next error when a retry fails", () => {
  render(Object.assign(new Error("first failure"), { digest: "123" }));
  const next = Object.assign(new Error("second failure"), { digest: "456" });

  act(() =>
    root?.render(
      createElement(AppError, { error: next, retry: vi.fn(), reset: vi.fn() }),
    ),
  );

  expect(recentClientErrors().at(-1)).toMatchObject({
    kind: "boundary",
    digest: "456",
  });
});
