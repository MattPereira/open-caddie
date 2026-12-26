import type { ImageUploadLimits } from "./compression";

export const IMAGE_UPLOAD_URL = "/api/upload";

const IMAGE_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
const SCORECARD_IMAGE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

export const IMAGE_UPLOAD_LIMITS: ImageUploadLimits = {
  maxBytes: IMAGE_UPLOAD_MAX_BYTES,
  compression: { maxSizeMB: 1, maxWidthOrHeight: 2400 },
  fallbackCompression: { maxSizeMB: 0.75, maxWidthOrHeight: 1800 },
};

export const SCORECARD_IMAGE_UPLOAD_LIMITS: ImageUploadLimits = {
  maxBytes: SCORECARD_IMAGE_UPLOAD_MAX_BYTES,
  compression: { maxSizeMB: 2, maxWidthOrHeight: 3000 },
  fallbackCompression: { maxSizeMB: 1.5, maxWidthOrHeight: 1800 },
};

export function getImageUploadMaxBytes(pathname: string) {
  if (
    pathname.startsWith("round-scorecards/") ||
    /^courses\/[^/]+\/scorecards\//.test(pathname)
  ) {
    return SCORECARD_IMAGE_UPLOAD_MAX_BYTES;
  }

  return IMAGE_UPLOAD_MAX_BYTES;
}
