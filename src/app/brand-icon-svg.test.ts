import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { brandIconSvg } from "./brand-icon-svg";

describe("the committed icon.svg", () => {
  it("matches brandIconSvg()", () => {
    const committed = readFileSync(
      join(import.meta.dirname, "icon.svg"),
      "utf8",
    );

    expect(
      committed,
      "src/app/icon.svg differs from brandIconSvg(). Run `pnpm icons`.",
    ).toBe(brandIconSvg());
  });
});
