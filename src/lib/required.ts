export function required<T>(value: T | null | undefined, what: string): T {
  if (value == null) throw new Error(`Expected ${what}`);
  return value;
}
