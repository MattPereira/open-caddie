import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} from "next/constants";
import loadConfig from "next/dist/server/config";
import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

describe("next.config", () => {
  it("leaves type checking to `pnpm typecheck` (TypeScript 7), not `next build` (TypeScript 5)", () => {
    expect(nextConfig.typescript?.ignoreBuildErrors).toBe(true);
  });

  it("keeps no dev cache on disk, since `next dev` started on a stale one reloads every page in a loop (#723)", () => {
    expect(nextConfig.experimental?.turbopackFileSystemCacheForDev).toBe(false);
  });

  it.each([PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD] as const)(
    "garbage-collects Turbopack's cache by Next's default in %s, since without it the cache never drops stale entries (#586)",
    async (phase) => {
      const { experimental } = await loadConfig(phase, import.meta.dirname);

      expect(nextConfig.experimental).not.toHaveProperty("turbopackGc");
      expect(experimental.turbopackGcOptions).toBeDefined();
    },
  );

  it("keeps `next dev` from writing its own blocks into AGENTS.md", async () => {
    const config = await loadConfig(
      PHASE_DEVELOPMENT_SERVER,
      import.meta.dirname,
    );

    expect(config.agentRules).toBe(false);
    expect(config.experimental.agentUpgrade).toBe(false);
  });
});
