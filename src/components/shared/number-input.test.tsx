// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { NumberInput } from "./number-input";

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

function render(props: Parameters<typeof NumberInput>[0]) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(createElement(NumberInput, props)));
  const input = container.querySelector("input");
  if (!input) throw new Error("NumberInput rendered no input");
  return input;
}

// React tracks a controlled input's value, so a plain `input.value = …` is
// swallowed; the native setter plus an input event is what a keystroke does.
function type(input: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("reports a typed number as a number", () => {
  const onChange = vi.fn();
  const input = render({ value: "", onChange });

  type(input, "12");

  expect(onChange).toHaveBeenCalledWith(12);
});

it("reports a cleared field as an empty string", () => {
  const onChange = vi.fn();
  const input = render({ value: 12, onChange });

  type(input, "");

  expect(onChange).toHaveBeenCalledWith("");
});

it.each([
  ["an empty string", ""],
  ["null", null],
  ["undefined", undefined],
] as const)("shows %s as an empty field", (_, value) => {
  const input = render({ value, onChange: () => {} });

  expect(input.value).toBe("");
});

it("shows a number as its digits", () => {
  const input = render({ value: 7, onChange: () => {} });

  expect(input.value).toBe("7");
});

it("is a number field, so phones open the number pad", () => {
  const input = render({ value: "", onChange: () => {} });

  expect(input.type).toBe("number");
});
