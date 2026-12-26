type ImageCompressionLimit = {
  maxSizeMB: number;
  maxWidthOrHeight: number;
};

export type ImageUploadLimits = {
  maxBytes: number;
  compression: ImageCompressionLimit;
  fallbackCompression: ImageCompressionLimit;
};

export function imageCompressionAttempts(limits: ImageUploadLimits) {
  return [
    {
      ...limits.compression,
      useWebWorker: true,
      fileType: "image/webp" as const,
      initialQuality: 0.85,
      maxIteration: 20,
    },
    {
      ...limits.fallbackCompression,
      useWebWorker: true,
      fileType: "image/webp" as const,
      initialQuality: 0.75,
      maxIteration: 25,
    },
  ];
}
