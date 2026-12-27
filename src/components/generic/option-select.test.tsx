// @vitest-environment jsdom

import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { OptionSelect } from "./option-select";

const clubs = [
  { value: "hustlers", label: "Handicap Hustlers" },
  { value: "mafia", label: "Mulligan Mafia" },
];

let root: Root | undefined;
const onChange = vi.fn<(value: string) => void>();
let setProps: (props: { value: string; options: typeof clubs }) => void;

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
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  onChange.mockReset();
  vi.unstubAllGlobals();
});

function Harness({ value, disabled }: { value: string; disabled?: boolean }) {
  const [props, set] = useState({ value, options: clubs });
  useEffect(() => {
    setProps = set;
  }, [set]);
  return (
    <form>
      <OptionSelect
        {...props}
        disabled={disabled}
        placeholder="Choose a Club"
        aria-invalid
        onChange={onChange}
      />
    </form>
  );
}

function render(value: string, disabled?: boolean) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Harness value={value} disabled={disabled} />));
}

function trigger() {
  const button = document.querySelector<HTMLButtonElement>("[role=combobox]");
  if (!button) throw new Error("No trigger rendered");
  return button;
}
const options = () => [
  ...document.querySelectorAll<HTMLElement>("[role=option]"),
];
const press = (target: HTMLElement, key: string) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });

it("shows the placeholder until something is chosen", () => {
  render("");
  expect(trigger().textContent).toBe("Choose a Club");
  expect(trigger().getAttribute("aria-invalid")).toBe("true");

  act(() => setProps({ value: "mafia", options: clubs }));

  expect(trigger().textContent).toBe("Mulligan Mafia");
});

it("offers every option, marks the current one and reports a new choice", () => {
  render("hustlers");

  press(trigger(), "Enter");
  expect(options().map((option) => option.textContent)).toEqual([
    "Handicap Hustlers",
    "Mulligan Mafia",
  ]);
  expect(options().map((option) => option.getAttribute("data-state"))).toEqual([
    "checked",
    "unchecked",
  ]);

  press(options()[1], "Enter");

  expect(onChange.mock.calls).toEqual([["mafia"]]);
  expect(options()).toEqual([]);
});

it("stays shut when disabled", () => {
  render("", true);
  expect(trigger().disabled).toBe(true);

  press(trigger(), "Enter");

  expect(options()).toEqual([]);
});

it("ignores the empty value the browser can send through the hidden select", () => {
  render("hustlers");
  const hidden = document.querySelector("select");
  if (!hidden) throw new Error("No hidden select rendered");

  act(() => {
    hidden.selectedIndex = -1;
    hidden.dispatchEvent(new Event("change", { bubbles: true }));
  });

  expect(onChange).not.toHaveBeenCalled();
  expect(trigger().textContent).toBe("Handicap Hustlers");
});
