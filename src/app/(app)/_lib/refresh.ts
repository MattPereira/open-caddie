import { refresh } from "next/cache";

/**
 * Re-renders the page the user is on after a successful write. Nothing is
 * cached across requests (ADR 0009), so this is all a write needs to show.
 */
export function refreshIfOk<T extends { ok: boolean }>(result: T): T {
  if (result.ok) refresh();
  return result;
}
