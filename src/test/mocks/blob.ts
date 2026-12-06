import { vi } from "vitest";

/** Stands in for `@vercel/blob` in every integration test (src/test/mocks/setup.ts). */
export const del = vi.fn();
