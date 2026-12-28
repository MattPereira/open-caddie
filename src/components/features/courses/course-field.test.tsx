// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useForm, useWatch } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));

import { Form } from "@/components/ui/form";
import { CourseField, type CourseFieldValues } from "./course-field";
import type { CourseChoice } from "./course-option";

const tee = (id: number) => ({ id, name: `Tee ${id}`, totalYards: null });
const course = (
  handle: string,
  name: string,
  tees: CourseChoice["tees"],
): CourseChoice => ({
  handle,
  name,
  tees,
  rating: "74.9",
  slope: 144,
  imgUrl: null,
});
const courses = [
  course("bethpage", "Bethpage Black", [tee(1), tee(2)]),
  course("pebble", "Pebble Beach", [tee(7)]),
  course("mauna", "Mauna Kea", []),
];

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
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function Harness({ initial }: { initial: CourseFieldValues }) {
  const form = useForm<CourseFieldValues>({ defaultValues: initial });
  const { dirtyFields, errors } = form.formState;
  const teeId = useWatch({ control: form.control, name: "teeId" });
  return (
    <Form {...form}>
      <CourseField courses={courses} canCreate={false} />
      <output>{teeId}</output>
      <button
        type="button"
        data-testid="fail"
        onClick={() => form.setError("teeId", { message: "Tee is required" })}
      >
        Fail
      </button>
      <p data-testid="tee-error">{errors.teeId?.message}</p>
      <p data-testid="tee-dirty">{String(!!dirtyFields.teeId)}</p>
    </Form>
  );
}

function openPicker({
  isMobile,
  initial = { courseHandle: "", teeId: 0 },
}: {
  isMobile: boolean;
  initial?: CourseFieldValues;
}) {
  vi.stubGlobal("matchMedia", () => ({
    matches: isMobile,
    addEventListener() {},
    removeEventListener() {},
  }));
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Harness initial={initial} />));
  act(() => container.querySelector("button")?.click());
}

function option(name: string) {
  const match = [
    ...document.querySelectorAll<HTMLElement>("[role=option]"),
  ].find((item) => item.textContent?.includes(name));
  if (!match) throw new Error(`No option for ${name}`);
  return match;
}

const byTestId = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid=${id}]`);
const teeId = () => document.querySelector("output")?.textContent;

describe.each([
  ["phone", true],
  ["desktop", false],
])("on a %s", (_, isMobile) => {
  it("picks the tee of a Course that has only one, and closes", () => {
    openPicker({ isMobile });

    act(() => option("Pebble Beach").click());

    expect(teeId()).toBe("7");
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("clears the tee when the new Course has several", () => {
    openPicker({ isMobile, initial: { courseHandle: "pebble", teeId: 7 } });

    act(() => option("Bethpage Black").click());

    expect(teeId()).toBe("0");
  });

  it("keeps the tee when the same Course is chosen again", () => {
    openPicker({ isMobile, initial: { courseHandle: "bethpage", teeId: 2 } });

    act(() => option("Bethpage Black").click());

    expect(teeId()).toBe("2");
  });
});

it("names the chosen Course on the field", () => {
  openPicker({ isMobile: true });
  const field = document.querySelector("button");
  expect(field?.textContent).toBe("Choose a Course");
  expect(field?.getAttribute("aria-label")).toBeNull();

  act(() => option("Pebble Beach").click());

  const chosen = document.querySelector("button");
  expect(chosen?.textContent).toBe("Pebble Beach");
  expect(chosen?.getAttribute("aria-label")).toBe("Course, Pebble Beach");
  expect(byTestId("tee-dirty")?.textContent).toBe("true");
});

it.each([
  ["drops the missing-tee error once it picks the tee", "Pebble Beach", ""],
  [
    "keeps the missing-tee error while a tee is still needed",
    "Bethpage Black",
    "Tee is required",
  ],
])("%s", (_, name, error) => {
  openPicker({ isMobile: false });
  act(() => byTestId("fail")?.click());

  act(() => option(name).click());

  expect(byTestId("tee-error")?.textContent).toBe(error);
});

it("marks the current choice and starts the list on it", () => {
  openPicker({
    isMobile: false,
    initial: { courseHandle: "pebble", teeId: 7 },
  });

  expect(option("Pebble Beach").textContent).toContain("Current choice");
  expect(option("Pebble Beach").getAttribute("aria-selected")).toBe("true");
  expect(option("Bethpage Black").textContent).not.toContain("Current choice");
});

it("focuses search on desktop but not on a phone, where it raises the keyboard", () => {
  openPicker({ isMobile: true });
  expect(document.activeElement?.getAttribute("data-slot")).toBe("command");

  act(() => root?.unmount());
  document.body.innerHTML = "";
  openPicker({ isMobile: false });
  expect(document.activeElement?.getAttribute("data-slot")).toBe(
    "command-input",
  );
});

it("shows rating and slope only when they can belong to one tee", () => {
  openPicker({ isMobile: true });

  expect(option("Pebble Beach").textContent).toContain("1 tee · 74.9 / 144");
  expect(option("Bethpage Black").textContent).toContain("2 tees");
  expect(option("Bethpage Black").textContent).not.toContain("144");
  expect(option("Mauna Kea").textContent).toContain("No tees yet");
});
