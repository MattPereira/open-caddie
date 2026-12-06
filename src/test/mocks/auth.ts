import { vi } from "vitest";

/** Stands in for `@/auth` in every integration test (src/test/mocks/setup.ts). */
export const auth = vi.fn();
