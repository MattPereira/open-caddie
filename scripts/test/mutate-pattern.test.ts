import { matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";
import { literalGlob, mutatePattern } from "./mutate-pattern";

describe("mutatePattern", () => {
  it.each([
    "src/modules/matches/lib/score.ts",
    "src/app/(app)/rounds/[id]/play/_components/live-scores.ts",
    "src/app/[...slug]/page.ts",
    "src/app/[[...slug]]/page.ts",
    "src/lib/what?.ts",
    "src/lib/all*.ts",
  ])("matches %s", (file) => {
    expect(matchesGlob(file, mutatePattern(file))).toBe(true);
  });

  it.each([
    ["src/app/(app)/x.ts", "src/app/app/x.ts"],
    ["src/app/[id]/x.ts", "src/app/i/x.ts"],
    ["src/lib/what?.ts", "src/lib/whats.ts"],
    ["src/lib/all*.ts", "src/lib/allofit.ts"],
  ])("keeps %s from matching %s", (file, other) => {
    expect(matchesGlob(other, mutatePattern(file))).toBe(false);
  });

  it("escapes the brackets and parentheses of route segments", () => {
    expect(mutatePattern("src/app/(app)/rounds/[id]/page.ts")).toBe(
      "src/app/[(]app[)]/rounds/[[]id[]]/page.ts",
    );
  });

  it("appends a line range unescaped", () => {
    expect(mutatePattern("src/app/(app)/x.ts", "3-7")).toBe(
      "src/app/[(]app[)]/x.ts:3-7",
    );
  });
});

describe("literalGlob", () => {
  it("escapes an integration test beside a route file for vitest's include", () => {
    const file = "src/app/(app)/rounds/[id]/page.integration.test.ts";
    expect(matchesGlob(file, literalGlob(file))).toBe(true);
    expect(literalGlob(file)).toBe(
      "src/app/[(]app[)]/rounds/[[]id[]]/page.integration.test.ts",
    );
  });
});
