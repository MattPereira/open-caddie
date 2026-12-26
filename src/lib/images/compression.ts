type ImageCompressionLimit = {
  maxSizeMB: number;
  maxWidthOrHeight: number;
};

export type ImageUploadLimits = {
  maxBytes: number;
  compression: ImageCompressionLimit;
  fallbackCompression: ImageCompressionLimit;
};

export function imageCompressionOptions(
  limits: ImageUploadLimits,
  attempt: "first" | "fallback",
) {
  const isFallback = attempt === "fallback";
  const limit = isFallback ? limits.fallbackCompression : limits.compression;

  return {
    maxSizeMB: limit.maxSizeMB,
    maxWidthOrHeight: limit.maxWidthOrHeight,
    useWebWorker: true,
    fileType: "image/webp" as const,
    initialQuality: isFallback ? 0.75 : 0.85,
    maxIteration: isFallback ? 25 : 20,
  };
}
