import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

import type { ImageUploadField } from "@/components/generic/image-upload-field";
import type { CourseScorecardImportView } from "@/modules/courses/server";
import { CourseImportReview } from "./course-import-review";

const pathPrefixes = vi.hoisted(() => [] as string[]);

vi.mock("@/components/generic/image-upload-field", () => ({
  ImageUploadField: ({
    pathPrefix,
  }: Parameters<typeof ImageUploadField>[0]) => {
    pathPrefixes.push(pathPrefix);
    return null;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../actions", () => ({}));

beforeEach(() => {
  pathPrefixes.length = 0;
});

const ID = "3f0c8f5e-6a57-4b0e-9d55-0f6c2d1f7a11";

it.each<[string, CourseScorecardImportView["target"], string]>([
  [
    "a new Course's draft folder",
    { kind: "new", name: "Pebble", handle: "pebble" },
    `courses/draft-${ID}/scorecards`,
  ],
  [
    "an existing Course's folder",
    { kind: "existing", id: 1, name: "Pebble", handle: "pebble" },
    "courses/pebble/scorecards",
  ],
])("uploads a replacement scorecard to %s", (_, target, pathPrefix) => {
  renderToStaticMarkup(
    createElement(CourseImportReview, {
      initialImport: {
        id: ID,
        status: "paused",
        revision: 1,
        expiresAt: null,
        target,
        parsed: { tees: [], holes: [] },
        proposedMatches: [],
        allowedIntents: ["retry_parsing", "replace_scorecard_image"],
        prompts: [{ id: "retry:parsing", kind: "retry_parsing" }],
      },
    }),
  );

  expect(pathPrefixes).toEqual([pathPrefix]);
});
