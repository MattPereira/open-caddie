export function pgCode(e: unknown): string | undefined {
  return (
    (e as { cause?: { code?: string }; code?: string })?.cause?.code ??
    (e as { code?: string })?.code
  );
}
