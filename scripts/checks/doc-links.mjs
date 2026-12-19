// @ts-check
import { posix } from "node:path";

export const DOC_PATHSPECS = [
  ":(glob)*.md",
  ":(glob)docs/**/*.md",
  ":(glob).agents/skills/**/*.md",
  ":(glob).claude/agents/**/*.md",
  ":(glob).sandcastle/**/*.md",
  ":(glob)src/**/README.md",
];

const VENDORED = /^\.(agents|claude)\/skills\/impeccable\//;

const FRONTMATTER = /^---\n[\s\S]*?\n---(?=\n|$)/;
const FENCE_OPEN = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}(?=[^`]*$)|~{3,})/;
const FENCE_CLOSE = /^[\s>]*(`{3,}|~{3,})\s*$/;
const BLOCK_START = String.raw`\n[ \t]*(?:\n|[-*+] |\d+[.)] |#{1,6} |>|\|)`;
const INLINE_CODE = new RegExp(
  "(?<![`\\\\])(`+)(?!`)((?:(?!" + BLOCK_START + ")[\\s\\S])*?[^`])\\1(?!`)",
  "g",
);

const INLINE_LINK =
  /(?<!\\)\]\(\s*(?:<([^<>\n]+)>|((?:[^\s()<>]|\([^\s()]*\))+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const LINK_DEFINITION =
  /^ {0,3}\[[^\]^][^\]]*\]:[ \t]*(?:<([^<>\n]+)>|([^\s<>]+))(?:[ \t]+["'(].*)?$/gm;
const EXTERNAL_OR_ABSOLUTE = /^(?:[a-z][a-z\d+.-]*:|\/)/i;

const HEADING = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/gm;

/**
 * @param {string[]} files
 * @param {{ installedSkills: string[], exists: (path: string) => boolean, read: (file: string) => string }} repo
 * @returns {{ file: string, line: number, link: string, reason: string }[]}
 */
export function brokenDocLinks(files, { installedSkills, exists, read }) {
  /** @type {Map<string, Set<string>>} */
  const slugsByFile = new Map();

  /** @param {string} file */
  function slugsOf(file) {
    const slugs = slugsByFile.get(file) ?? headingSlugs(read(file));
    slugsByFile.set(file, slugs);
    return slugs;
  }

  /**
   * @param {string} file
   * @param {string} link
   */
  function brokenReason(file, link) {
    const [, path, anchor] = /^([^?#]*)[^#]*#?(.*)$/.exec(link) ?? [];
    const target = path ? posix.join(posix.dirname(file), decode(path)) : file;
    if (!exists(target)) return "no such file";
    if (
      anchor &&
      target.endsWith(".md") &&
      !slugsOf(target).has(decode(anchor))
    )
      return "no such heading";
    return null;
  }

  return files
    .filter(
      (file) =>
        !VENDORED.test(file) && !isInInstalledSkill(file, installedSkills),
    )
    .flatMap((file) =>
      relativeLinks(read(file)).flatMap(({ line, link }) => {
        const reason = brokenReason(file, link);
        return reason ? [{ file, line, link, reason }] : [];
      }),
    );
}

/**
 * @param {string} file
 * @param {string[]} installedSkills
 */
function isInInstalledSkill(file, installedSkills) {
  return installedSkills.some((skill) =>
    file.startsWith(`.agents/skills/${skill}/`),
  );
}

/** @param {string} markdown */
function relativeLinks(markdown) {
  const prose = withoutCodeBlocks(markdown).replace(INLINE_CODE, blankOut);
  return [...prose.matchAll(INLINE_LINK), ...prose.matchAll(LINK_DEFINITION)]
    .sort((a, b) => a.index - b.index)
    .map((match) => ({
      line: prose.slice(0, match.index).split("\n").length,
      link: match[1] ?? match[2],
    }))
    .filter(({ link }) => !EXTERNAL_OR_ABSOLUTE.test(link));
}

/** @param {string} markdown */
function headingSlugs(markdown) {
  /** @type {Set<string>} */
  const slugs = new Set();
  for (const [, heading] of withoutCodeBlocks(markdown).matchAll(HEADING)) {
    const base = slugify(heading);
    let slug = base;
    for (let repeat = 1; slugs.has(slug); repeat++) slug = `${base}-${repeat}`;
    slugs.add(slug);
  }
  return slugs;
}

/** @param {string} heading */
function slugify(heading) {
  return heading
    .split(/(`+[^`]+`+)/)
    .map((part) => (part.startsWith("`") ? part : renderedText(part)))
    .join("")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replaceAll(" ", "-");
}

/** @param {string} inlineMarkdown */
function renderedText(inlineMarkdown) {
  return inlineMarkdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/(?<![\p{L}\p{N}_])(_{1,2})(.+?)\1(?![\p{L}\p{N}_])/gu, "$2");
}

/** @param {string} markdown */
function withoutCodeBlocks(markdown) {
  let fence = "";
  return markdown
    .replaceAll("\r\n", "\n")
    .replace(FRONTMATTER, blankOut)
    .split("\n")
    .map((line) => {
      if (fence) {
        if (FENCE_CLOSE.exec(line)?.[1].startsWith(fence)) fence = "";
        return "";
      }
      fence = FENCE_OPEN.exec(line)?.[1] ?? "";
      return fence ? "" : line;
    })
    .join("\n");
}

/** @param {string} text */
function blankOut(text) {
  return text.replace(/[^\n]/g, " ");
}

/** @param {string} urlPart */
function decode(urlPart) {
  try {
    return decodeURIComponent(urlPart);
  } catch {
    return urlPart;
  }
}
