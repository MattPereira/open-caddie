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

  it("leaves Turbopack's cache GC on by Next's default in builds, since without it the cache never drops stale entries (#586)", async () => {
    const { experimental } = await loadConfig(
      PHASE_PRODUCTION_BUILD,
      import.meta.dirname,
    );

    expect(nextConfig.experimental).not.toHaveProperty("turbopackGc");
    expect(experimental.turbopackGcOptions).toBeDefined();
  });

  it("keeps Next's docs block out of AGENTS.md, and leaves upgrade reminders at Next's default, whose block is committed there", async () => {
    const config = await loadConfig(
      PHASE_DEVELOPMENT_SERVER,
      import.meta.dirname,
    );

    expect(config.agentRules).toBe(false);
    expect(nextConfig.experimental).not.toHaveProperty("agentUpgrade");
    expect(config.experimental.agentUpgrade).toBe("security");
  });
});
