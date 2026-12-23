import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

describe("next.config", () => {
  it("leaves type checking to `pnpm typecheck` (TypeScript 7), not `next build` (TypeScript 5)", () => {
    expect(nextConfig.typescript?.ignoreBuildErrors).toBe(true);
  });
});
