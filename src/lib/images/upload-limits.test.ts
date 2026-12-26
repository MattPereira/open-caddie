import { describe, expect, it } from "vitest";

import {
  getImageUploadMaxBytes,
  IMAGE_UPLOAD_LIMITS,
  IMAGE_UPLOAD_URL,
  SCORECARD_IMAGE_UPLOAD_LIMITS,
} from "./upload-limits";

it("caps images at 2 MB", () => {
  expect(IMAGE_UPLOAD_LIMITS.maxBytes).toBe(2_097_152);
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
    expect(getImageUploadMaxBytes(pathname)).toBe(IMAGE_UPLOAD_LIMITS.maxBytes);
  });
});

it("uploads through the app's upload route", () => {
  expect(IMAGE_UPLOAD_URL).toBe("/api/upload");
});

describe("upload limit presets", () => {
  it("compresses a photo or avatar to 1 MB and 2400 px, then 0.75 MB and 1800 px", () => {
    expect(IMAGE_UPLOAD_LIMITS).toEqual({
      maxBytes: 2_097_152,
      compression: { maxSizeMB: 1, maxWidthOrHeight: 2400 },
      fallbackCompression: { maxSizeMB: 0.75, maxWidthOrHeight: 1800 },
    });
  });

  it("compresses a scorecard to 2 MB and 3000 px, then 1.5 MB and 1800 px", () => {
    expect(SCORECARD_IMAGE_UPLOAD_LIMITS).toEqual({
      maxBytes: 4_194_304,
      compression: { maxSizeMB: 2, maxWidthOrHeight: 3000 },
      fallbackCompression: { maxSizeMB: 1.5, maxWidthOrHeight: 1800 },
    });
  });

  it.each([
    [
      "round-scorecards/pebble/7/match-3/image.webp",
      SCORECARD_IMAGE_UPLOAD_LIMITS,
    ],
    [
      "courses/pebble-beach/scorecards/image.webp",
      SCORECARD_IMAGE_UPLOAD_LIMITS,
    ],
    ["courses/pebble-beach/image.webp", IMAGE_UPLOAD_LIMITS],
    ["users/7/image.webp", IMAGE_UPLOAD_LIMITS],
  ])(
    "lets the route accept what the preset for %s produces",
    (pathname, preset) => {
      expect(getImageUploadMaxBytes(pathname)).toBe(preset.maxBytes);
    },
  );
});
