import { expect, it } from "vitest";

import { imageCompressionOptions } from "./compression";

const limits = {
  maxBytes: 1_000_000,
  compression: { maxSizeMB: 0.9, maxWidthOrHeight: 2000 },
  fallbackCompression: { maxSizeMB: 0.5, maxWidthOrHeight: 1200 },
};

it("compresses to the first limit as WebP at high quality", () => {
  expect(imageCompressionOptions(limits, "first")).toEqual({
    maxSizeMB: 0.9,
    maxWidthOrHeight: 2000,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.85,
    maxIteration: 20,
  });
});

it("retries to the fallback limit at lower quality with more iterations", () => {
  expect(imageCompressionOptions(limits, "fallback")).toEqual({
    maxSizeMB: 0.5,
    maxWidthOrHeight: 1200,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.75,
    maxIteration: 25,
  });
});
