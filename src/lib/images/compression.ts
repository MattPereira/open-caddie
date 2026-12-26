type ImageCompressionLimit = {
  maxSizeMB: number;
  maxWidthOrHeight: number;
};

export type ImageUploadLimits = {
  maxBytes: number;
  compression: ImageCompressionLimit;
  fallbackCompression: ImageCompressionLimit;
};

const WEBP_IN_A_WORKER = {
  useWebWorker: true,
  fileType: "image/webp" as const,
};

export function imageCompressionAttempts(limits: ImageUploadLimits) {
  return [
    {
      ...limits.compression,
      ...WEBP_IN_A_WORKER,
      initialQuality: 0.85,
      maxIteration: 20,
    },
    {
      ...limits.fallbackCompression,
      ...WEBP_IN_A_WORKER,
      initialQuality: 0.75,
      maxIteration: 25,
    },
  ];
}
