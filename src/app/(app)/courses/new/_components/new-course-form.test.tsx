// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { NewCourseForm } from "./new-course-form";

vi.mock("../../actions", () => ({ startCourseScorecardImport: vi.fn() }));
vi.mock("@vercel/blob/client", () => ({ upload: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  unstable_rethrow: () => {},
}));

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<NewCourseForm />));
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

it("takes both photos before the Course has a name", () => {
  const uploads = [...document.querySelectorAll("button")].filter((button) =>
    button.textContent?.startsWith("Upload"),
  );

  expect(uploads.map(({ textContent }) => textContent)).toEqual([
    "Upload a photo of the Course",
    "Upload a photo of the blank scorecard",
  ]);
  expect(uploads.every(({ disabled }) => !disabled)).toBe(true);
});
