import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { ImageUploadField } from "@/components/generic/image-upload-field";
import {
  IMAGE_UPLOAD_LIMITS,
  SCORECARD_IMAGE_UPLOAD_LIMITS,
} from "@/lib/images/upload-limits";
import type { CourseForEdit } from "@/modules/courses/server";
import { CourseForm } from "./course-form";

type UploadFieldProps = Parameters<typeof ImageUploadField>[0];

const uploadFields = vi.hoisted(() => [] as UploadFieldProps[]);

vi.mock("@/components/generic/image-upload-field", () => ({
  ImageUploadField: (props: UploadFieldProps) => {
    uploadFields.push(props);
    return null;
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("../actions", () => ({
  startExistingCourseScorecardImport: vi.fn(),
  deleteCourse: vi.fn(),
  updateCourse: vi.fn(),
}));

const course = {
  id: 1,
  handle: "pebble",
  name: "Pebble",
  imgUrl: null,
  scorecardImgUrl: null,
  holes: [{ hole: 1, par: 4, handicap: 7 }],
  tees: [
    {
      id: "tee-1",
      name: "Blue",
      color: null,
      rating: 72.1,
      slope: 130,
      sortOrder: 0,
      yardages: [380],
    },
  ],
} as unknown as CourseForEdit;

it("uploads the course photo to the image limits and its scorecard to the scorecard limits", () => {
  renderToStaticMarkup(createElement(CourseForm, { course, canDelete: false }));

  expect(
    uploadFields.map(({ pathPrefix, uploadUrl, limits }) => ({
      pathPrefix,
      uploadUrl,
      limits,
    })),
  ).toEqual([
    {
      pathPrefix: "courses/pebble",
      uploadUrl: "/api/upload",
      limits: IMAGE_UPLOAD_LIMITS,
    },
    {
      pathPrefix: "courses/pebble/scorecards",
      uploadUrl: "/api/upload",
      limits: SCORECARD_IMAGE_UPLOAD_LIMITS,
    },
  ]);
});

it.each([
  ["offers", "a Platform Admin", true],
  ["doesn't offer", "the Course's creator", false],
])("%s %s the delete button", (_, _who, canDelete) => {
  const html = renderToStaticMarkup(
    createElement(CourseForm, { course, canDelete }),
  );

  expect(html.includes("Delete course")).toBe(canDelete);
});
