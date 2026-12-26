import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

describe("next.config", () => {
  it("leaves type checking to `pnpm typecheck` (TypeScript 7), not `next build` (TypeScript 5)", () => {
    expect(nextConfig.typescript?.ignoreBuildErrors).toBe(true);
  });

  it("keeps no dev cache on disk, since `next dev` started on a stale one reloads every page in a loop (#723)", () => {
    expect(nextConfig.experimental?.turbopackFileSystemCacheForDev).toBe(false);
  });
});
