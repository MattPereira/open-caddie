// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { typeInto } from "@/test/type-into";
import { NewCourseForm } from "./new-course-form";

type UploadProps = {
  title: string;
  pathPrefix: string;
  onChange: (url: string) => void;
  onUploadingChange: (uploading: boolean) => void;
};

const { startCourseScorecardImport, replace, uploads } = vi.hoisted(() => ({
  startCourseScorecardImport: vi.fn(),
  replace: vi.fn(),
  uploads: new Map<string, UploadProps>(),
}));

vi.mock("../../actions", () => ({ startCourseScorecardImport }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  unstable_rethrow: () => {},
}));
vi.mock("@/components/generic/image-upload-field", () => ({
  ImageUploadField: (props: UploadProps) => {
    uploads.set(props.title, props);
    return null;
  },
}));

const PHOTO = "https://blob.example/photo.webp";
const SCORECARD = "https://blob.example/scorecard.webp";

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
  uploads.clear();
  startCourseScorecardImport.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

const upload = (title: string) => required(uploads.get(title), title);

async function submit() {
  await act(async () => {
    required(document.querySelector("form"), "form").requestSubmit();
  });
}

async function createPebble() {
  typeInto(
    required(document.querySelector<HTMLInputElement>("input"), "name"),
    "Pebble Beach",
  );
  act(() => {
    upload("Course photo").onChange(PHOTO);
    upload("Scorecard photo").onChange(SCORECARD);
  });
  await submit();
}

it("sends the name and both photos, then opens the published Course", async () => {
  startCourseScorecardImport.mockResolvedValue({
    outcome: "published",
    handle: "pebble-beach",
  });
  await createPebble();

  expect(startCourseScorecardImport).toHaveBeenCalledWith({
    name: "Pebble Beach",
    imgUrl: PHOTO,
    scorecardImgUrl: SCORECARD,
  });
  expect(replace).toHaveBeenCalledWith("/courses/pebble-beach");
});

it("opens the import when the scorecard leaves questions", async () => {
  startCourseScorecardImport.mockResolvedValue({
    outcome: "paused",
    import: { id: "import-1" },
  });
  await createPebble();

  expect(replace).toHaveBeenCalledWith("/courses/imports/import-1");
});

it("shows why the import was refused", async () => {
  startCourseScorecardImport.mockResolvedValue({
    outcome: "rejected",
    error: "Name taken.",
  });
  await createPebble();

  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Name taken.",
  );
  expect(replace).not.toHaveBeenCalled();
});

it("asks for everything missing without sending", async () => {
  await submit();

  for (const message of [
    "Name is required",
    "Course photo is required",
    "Scorecard photo is required",
  ]) {
    expect(document.body.textContent).toContain(message);
  }
  expect(startCourseScorecardImport).not.toHaveBeenCalled();
});

it("keeps both photos in one draft folder, scorecards apart", () => {
  const folder = upload("Course photo").pathPrefix;
  expect(folder).toMatch(/^courses\/draft-[0-9a-f-]{36}$/);
  expect(upload("Scorecard photo").pathPrefix).toBe(`${folder}/scorecards`);
});

it.each(["Course photo", "Scorecard photo"])(
  "can't be submitted while the %s uploads",
  (title) => {
    const create = required(
      document.querySelector<HTMLButtonElement>("button[type=submit]"),
      "Create",
    );
    act(() => upload(title).onUploadingChange(true));
    expect(create.disabled).toBe(true);

    act(() => upload(title).onUploadingChange(false));
    expect(create.disabled).toBe(false);
  },
);
