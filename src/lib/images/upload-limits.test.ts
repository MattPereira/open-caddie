import { describe, expect, it } from "vitest";

import {
  getImageUploadMaxBytes,
  IMAGE_UPLOAD_MAX_BYTES,
  SCORECARD_IMAGE_UPLOAD_MAX_BYTES,
} from "./upload-limits";

describe("getImageUploadMaxBytes", () => {
  it("caps images at 2 MB and scorecards at 4 MB", () => {
    expect(IMAGE_UPLOAD_MAX_BYTES).toBe(2_097_152);
    expect(SCORECARD_IMAGE_UPLOAD_MAX_BYTES).toBe(4_194_304);
  });

  it.each([
    "round-scorecards/abc.png",
    "courses/pebble-beach/scorecards/front.png",
  ])("allows a scorecard's limit for %s", (pathname) => {
    expect(getImageUploadMaxBytes(pathname)).toBe(
      SCORECARD_IMAGE_UPLOAD_MAX_BYTES,
    );
  });

  it.each([
    "avatars/abc.png",
    "x/round-scorecards/abc.png",
    "x/courses/pebble-beach/scorecards/front.png",
    "courses/pebble-beach/photos/scorecards/front.png",
    "courses//scorecards/front.png",
    "courses/pebble-beach/scorecards",
  ])("allows an image's limit for %s", (pathname) => {
    expect(getImageUploadMaxBytes(pathname)).toBe(IMAGE_UPLOAD_MAX_BYTES);
  });
});
