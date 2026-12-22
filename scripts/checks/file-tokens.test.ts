import { describe, expect, it } from "vitest";

import lintStagedConfig from "../../lint-staged.config.mjs";
import { oversizedFiles, SOURCE_PATHSPECS } from "./file-tokens.mjs";

const sizes: Record<string, number> = {
  "src/app/small.tsx": 20_000,
  "src/app/big.tsx": 20_001,
  "src/components/ui/sidebar.tsx": 30_000,
  ".claude/skills/impeccable/scripts/live.js": 30_000,
  ".agents/skills/impeccable/scripts/live.js": 30_000,
  ".claude/skills/pr/big.mjs": 30_000,
};

const oversized = (files: string[]) =>
  oversizedFiles(files, (file) => sizes[file]);

describe("oversizedFiles", () => {
  it("allows a file at the limit and names one a byte over", () => {
    expect(oversized(["src/app/small.tsx", "src/app/big.tsx"])).toEqual([
      { file: "src/app/big.tsx", tokens: 5001 },
    ]);
  });

  it("ignores vendored shadcn components and the impeccable skill", () => {
    expect(
      oversized([
        "src/components/ui/sidebar.tsx",
        ".claude/skills/impeccable/scripts/live.js",
        ".agents/skills/impeccable/scripts/live.js",
      ]),
    ).toEqual([]);
  });

  it("checks other skills", () => {
    expect(oversized([".claude/skills/pr/big.mjs"])).toHaveLength(1);
  });
});

describe("SOURCE_PATHSPECS", () => {
  it("lists the extensions the pre-commit hook passes to the file-token check", () => {
    const glob = Object.entries(lintStagedConfig).find(
      ([, tasks]) =>
        Array.isArray(tasks) &&
        tasks.includes("node scripts/checks/check-file-tokens.mjs"),
    )?.[0];
    const extensions = glob?.match(/^\*\.\{([^{}]+)\}$/)?.[1].split(",");

    expect(extensions?.map((extension) => `*.${extension}`).sort()).toEqual(
      [...SOURCE_PATHSPECS].sort(),
    );
  });
});
