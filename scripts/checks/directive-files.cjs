// @ts-check

/* oxlint-disable typescript/no-require-imports -- CJS, for the depcruise config */
const { readdirSync, readFileSync } = require("node:fs");

const SOURCE_EXTENSION = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const PROLOGUE_ITEM =
  /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(["'])([^"'\n]*)\1\s*;?)/;

/**
 * @param {string} source
 * @param {string} directive
 */
function hasDirective(source, directive) {
  let rest = source;
  for (;;) {
    const match = PROLOGUE_ITEM.exec(rest);
    if (!match) return false;
    if (match[2] === directive) return true;
    rest = rest.slice(match[0].length);
  }
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    return SOURCE_EXTENSION.test(entry.name) ? [path] : [];
  });
}

/**
 * @param {string} dir
 * @param {string} directive
 */
function filesWithDirective(dir, directive) {
  return sourceFiles(dir).filter((path) =>
    hasDirective(String(readFileSync(path)), directive),
  );
}

/** @param {string[]} paths */
function exactPaths(paths) {
  const escaped = paths.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return `^(${escaped.join("|")})$`;
}

module.exports = { hasDirective, filesWithDirective, exactPaths };
