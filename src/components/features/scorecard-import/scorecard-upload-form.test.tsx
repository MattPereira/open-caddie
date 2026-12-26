import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { ImageUploadField } from "@/components/generic/image-upload-field";
import { SCORECARD_IMAGE_UPLOAD_LIMITS } from "@/lib/images/upload-limits";
import { ScorecardUploadForm } from "./scorecard-upload-form";

type UploadFieldProps = Parameters<typeof ImageUploadField>[0];

const uploadFields = vi.hoisted(() => [] as UploadFieldProps[]);

vi.mock("@/components/generic/image-upload-field", () => ({
  ImageUploadField: (props: UploadFieldProps) => {
    uploadFields.push(props);
    return null;
  },
}));

it("uploads the scorecard photo to the scorecard limits", () => {
  renderToStaticMarkup(
    createElement(ScorecardUploadForm, {
      action: vi.fn(),
      cancelHref: "/matches/3",
      draftStorageKey: "scorecard-draft",
      players: [],
      uploadPathPrefix: "round-scorecards/pebble/7/match-3",
    }),
  );

  expect(uploadFields).toHaveLength(1);
  expect(uploadFields[0]).toMatchObject({
    pathPrefix: "round-scorecards/pebble/7/match-3",
    uploadUrl: "/api/upload",
    limits: SCORECARD_IMAGE_UPLOAD_LIMITS,
  });
});
