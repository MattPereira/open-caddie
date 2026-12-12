import { describe, expect, it } from "vitest";

import {
  getImageUploadMaxBytes,
  IMAGE_UPLOAD_MAX_BYTES,
} from "./upload-limits";

it("caps images at 2 MB", () => {
  expect(IMAGE_UPLOAD_MAX_BYTES).toBe(2_097_152);
});

describe("getImageUploadMaxBytes", () => {
  it.each([
    "round-scorecards/abc.png",
    "courses/pebble-beach/scorecards/front.png",
  ])("allows a scorecard 4 MB for %s", (pathname) => {
    expect(getImageUploadMaxBytes(pathname)).toBe(4_194_304);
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
