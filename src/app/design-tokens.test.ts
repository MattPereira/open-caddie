import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
const css = readFileSync(join(import.meta.dirname, "globals.css"), "utf8");

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No ${selector} block in globals.css`);
  return css.slice(start, css.indexOf("}", start));
}

function tokenValue(selector: string, token: string): string | undefined {
  return block(selector).match(new RegExp(`--${token}:\\s*([^;]+);`))?.[1];
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe("design tokens", () => {
  it.each([
    "success",
    "success-foreground",
    "warning",
    "warning-foreground",
    "hero",
  ])("defines --%s in both themes and registers it with Tailwind", (token) => {
    expect(tokenValue(":root", token)).toMatch(/^oklch\(/);
    expect(tokenValue(".dark", token)).toMatch(/^oklch\(/);
    expect(block("@theme inline")).toContain(
      `--color-${token}: var(--${token});`,
    );
  });

  it.each([":root", ".dark"])(
    "keeps every %s neutral on the warm taupe hues",
    (theme) => {
      const neutrals = [
        "background",
        "foreground",
        "card",
        "popover",
        "secondary",
        "secondary-foreground",
        "muted",
        "muted-foreground",
        "accent",
        "accent-foreground",
        "border",
        "ring",
        "sidebar",
      ];
      const coolOnes = neutrals.filter((token) => {
        const [, chroma, hue] =
          tokenValue(theme, token)?.match(/oklch\([\d.]+ ([\d.]+) ([\d.]+)/) ??
          [];
        if (chroma === undefined) return false;
        return Number(chroma) > 0 && (Number(hue) < 15 || Number(hue) > 70);
      });
      expect(coolOnes).toEqual([]);
    },
  );

  it("leaves no raw Tailwind palette color in a component", () => {
    const raw = /\b(?:green|emerald|amber|zinc|slate)-\d{2,3}\b/;
    const offenders = sourceFiles(SRC)
      .filter((file) => raw.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });
});
