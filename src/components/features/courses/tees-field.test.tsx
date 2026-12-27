// @vitest-environment jsdom

import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useForm, type UseFormReturn } from "react-hook-form";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Form } from "@/components/ui/form";
import type { CourseFieldValues } from "./course-field";
import { TeesField } from "./tees-field";

const tee = (id: number) => ({ id, name: `Tee ${id}`, totalYards: null });
const courses = [
  { handle: "bethpage", name: "Bethpage Black", tees: [tee(1), tee(2)] },
  { handle: "mauna", name: "Mauna Kea", tees: [tee(3), tee(4)] },
  { handle: "bare", name: "Bare Links", tees: [] },
];

let root: Root | undefined;
let form: UseFormReturn<CourseFieldValues>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function Harness({ initial }: { initial: CourseFieldValues }) {
  const created = useForm<CourseFieldValues>({ defaultValues: initial });
  useEffect(() => {
    form = created;
  }, [created]);
  return (
    <Form {...created}>
      <TeesField courses={courses} />
    </Form>
  );
}

function render(initial: CourseFieldValues) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Harness initial={initial} />));
}

function changeTo(courseHandle: string, teeId: number) {
  act(() => {
    form.setValue("courseHandle", courseHandle);
    form.setValue("teeId", teeId);
  });
}

function requireTee() {
  act(() => form.setError("teeId", { message: "Tee is required" }));
}

const status = () => document.querySelector("output")?.textContent;
const isInvalid = () =>
  document.querySelector("[role=combobox]")?.getAttribute("aria-invalid");

it("holds the missing-tee error until a Course is chosen", () => {
  render({ courseHandle: "", teeId: 0 });
  requireTee();
  expect(document.body.textContent).not.toContain("Tee is required");
  expect(isInvalid()).toBe("false");

  changeTo("bethpage", 0);

  expect(document.body.textContent).toContain("Tee is required");
  expect(isInvalid()).toBe("true");
});

it("says the tees were cleared until new ones are chosen", () => {
  render({ courseHandle: "bethpage", teeId: 1 });
  expect(status()).toBe("");

  changeTo("mauna", 0);
  expect(status()).toBe("Tees cleared. Choose tees for Mauna Kea.");

  changeTo("mauna", 3);
  expect(status()).toBe("");
});

it.each([
  ["a first Course is chosen", { courseHandle: "", teeId: 0 }, "bethpage"],
  [
    "the new Course has no tees",
    { courseHandle: "bethpage", teeId: 1 },
    "bare",
  ],
  [
    "the Course is the one the tees came from",
    { courseHandle: "bethpage", teeId: 1 },
    "bethpage",
  ],
])("stays quiet when %s", (_, initial, handle) => {
  render(initial);

  changeTo(handle, 0);

  expect(status()).toBe("");
});
