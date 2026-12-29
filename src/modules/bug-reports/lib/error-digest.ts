export function errorDigest(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  if (!("digest" in error) || typeof error.digest !== "string") {
    return undefined;
  }
  return error.digest;
}
