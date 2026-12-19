import { describe, expect, it } from "vitest";

import { brokenDocLinks } from "./doc-links.mjs";

function broken(
  repo: Record<string, string>,
  { installedSkills = [] as string[], directories = [] as string[] } = {},
) {
  return brokenDocLinks(Object.keys(repo), {
    installedSkills,
    exists: (path) => path in repo || directories.includes(path),
    read: (file) => repo[file],
  }).map(({ file, line, link, reason }) => `${file}:${line} ${link} ${reason}`);
}

describe("brokenDocLinks", () => {
  it("names the file, line and link when the linked file is missing", () => {
    expect(
      broken({ "docs/agents/a.md": "# A\n\nSee [b](../b.md) and [c](c.md)." }),
    ).toEqual([
      "docs/agents/a.md:3 ../b.md no such file",
      "docs/agents/a.md:3 c.md no such file",
    ]);
  });

  it("resolves files and directories from the linking file", () => {
    expect(
      broken(
        {
          "docs/agents/a.md":
            "[b](../b.md) [root](../../README.md) [checks](../../scripts/checks)",
          "docs/b.md": "",
          "README.md": "",
        },
        { directories: ["scripts/checks"] },
      ),
    ).toEqual([]);
  });

  it("ignores external URLs and absolute paths", () => {
    expect(
      broken({
        "a.md":
          "[a](https://example.com/x.md#y) [b](mailto:a@b.c) [c](//cdn.com/x) [d](/tmp/shot.png)",
      }),
    ).toEqual([]);
  });

  it("reads titles, angle brackets, encoded paths, images and definitions", () => {
    expect(
      broken({
        "a.md": [
          '[a](gone-1.md "Title")',
          "[b](<gone 2.md>)",
          "[c](here%20now.md) [c](gone%203.md)",
          "[![alt](gone-4.png)](gone-5.md)",
          "[d]: gone-6.md",
        ].join("\n"),
        "here now.md": "",
      }),
    ).toEqual([
      "a.md:1 gone-1.md no such file",
      "a.md:2 gone 2.md no such file",
      "a.md:3 gone%203.md no such file",
      "a.md:4 gone-4.png no such file",
      "a.md:4 gone-5.md no such file",
      "a.md:5 gone-6.md no such file",
    ]);
  });

  it("names a link to a heading the target file lacks", () => {
    expect(
      broken({
        "a.md": "[rank](b.md#2-rank) [old](b.md#2-sort) [none](c.md#x)",
        "b.md": "## 2. Rank",
      }),
    ).toEqual([
      "a.md:1 b.md#2-sort no such heading",
      "a.md:1 c.md#x no such file",
    ]);
  });

  it("checks same-file anchors", () => {
    expect(
      broken({ "a.md": "# Terms\n\n[terms](#terms)\n[gone](#gone)" }),
    ).toEqual(["a.md:4 #gone no such heading"]);
  });

  it("checks anchors only in Markdown files", () => {
    expect(broken({ "a.md": "[line](b.ts#L10)", "b.ts": "" })).toEqual([]);
  });

  it("numbers repeated headings", () => {
    expect(
      broken({
        "a.md":
          "## Check\n## Check\n## Check\n[0](#check) [1](#check-1) [2](#check-2) [3](#check-3)",
      }),
    ).toEqual(["a.md:4 #check-3 no such heading"]);
  });

  it.each([
    ["## `UPSTREAM.md` template", "upstreammd-template"],
    ["## Files & folders: what's new?", "files--folders-whats-new"],
    ["## The [Board](board.md) *terms*", "the-board-terms"],
    ["## Run `gh <n>` on _this_ snake_case", "run-gh-n-on-this-snake_case"],
    ["## Closed ##", "closed"],
    ["## Café", "caf%C3%A9"],
  ])("slugs %s as GitHub does", (heading, slug) => {
    expect(
      broken({ "a.md": `${heading}\n\n[x](#${slug})`, "board.md": "" }),
    ).toEqual([]);
  });

  it("ignores links and headings in fenced code", () => {
    expect(
      broken({
        "a.md": [
          "````markdown",
          "```",
          "[x](gone.md)",
          "```",
          "## Template",
          "````",
          "- item",
          "  ~~~",
          "  [x](gone.md)",
          "  ~~~",
          "[template](#template)",
        ].join("\n"),
      }),
    ).toEqual(["a.md:11 #template no such heading"]);
  });

  it("ignores links in inline code but not links around it", () => {
    expect(
      broken({
        "a.md": [
          "`[x](gone.md)` ``a ` [x](gone.md)`` `starts",
          "[x](gone.md) ends` [`code`](real-1.md)",
          "",
          "- a stray ` backtick",
          "- [x](real-2.md) and ` another",
        ].join("\n"),
      }),
    ).toEqual([
      "a.md:2 real-1.md no such file",
      "a.md:5 real-2.md no such file",
    ]);
  });

  it("ignores frontmatter", () => {
    expect(
      broken({ "a.md": "---\n# name\nd: [x](gone.md)\n---\n[n](#name)" }),
    ).toEqual(["a.md:5 #name no such heading"]);
  });

  it("skips installed skills and impeccable as sources but not as targets", () => {
    expect(
      broken(
        {
          ".agents/skills/tdd/SKILL.md": "# TDD\n[x](gone.md)",
          ".agents/skills/impeccable/SKILL.md": "[x](gone.md)",
          ".claude/skills/impeccable/SKILL.md": "[x](gone.md)",
          ".agents/skills/tdd-ours/SKILL.md":
            "[x](../tdd/SKILL.md#tdd) [x](../tdd/SKILL.md#gone)",
        },
        { installedSkills: ["tdd"] },
      ),
    ).toEqual([
      ".agents/skills/tdd-ours/SKILL.md:1 ../tdd/SKILL.md#gone no such heading",
    ]);
  });
});
