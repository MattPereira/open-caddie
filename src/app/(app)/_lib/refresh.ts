import { refresh } from "next/cache";

export function refreshIfOk<T extends { ok: boolean }>(result: T): T {
  if (result.ok) refresh();
  return result;
}
