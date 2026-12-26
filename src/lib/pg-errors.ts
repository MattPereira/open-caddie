type DriverError = { code?: string; constraint?: string };

function field(e: unknown, key: keyof DriverError): string | undefined {
  return (
    (e as { cause?: DriverError } | null)?.cause?.[key] ??
    (e as DriverError | null)?.[key]
  );
}

export function pgCode(e: unknown): string | undefined {
  return field(e, "code");
}

/** @internal Integration tests read which constraint refused a write. */
export function pgConstraint(e: unknown): string | undefined {
  return field(e, "constraint");
}
