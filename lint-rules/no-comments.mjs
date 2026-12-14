// #435: code explains itself; a decision's why lives in the commit message or
// an ADR. On for the whole repo in .oxlintrc.json, which exempts vendored code
// and lists the files still waiting for a /comment-audit sweep (the ratchet).
//
// Kept: comments a tool reads. Directives may carry a `-- reason` tail, and
// `@internal` keeps its reason because test-audit finds Seams by it. tsc reads
// `@ts-check` and JSDoc type tags in plain JS; any prose beside them is banned.

const DIRECTIVE =
  /^\s*(?:oxlint-(?:disable|enable)(?:-next-line|-line)?|@vitest-environment|@ts-expect-error)(?:\s|:|$)/;

const INTERNAL = /^@internal(?:\s(?!.*\s@\w).*)?$/;

const TS_CHECK = /^\s*@ts-(?:no)?check\s*$/;

function jsDocText(comment) {
  if (comment.type !== "Block" || !comment.value.startsWith("*")) return null;
  return comment.value
    .slice(1)
    .split("\n")
    .map((line) => line.replace(/^\s*\*?/, "").trim())
    .join(" ")
    .trim();
}

function afterType(rest) {
  const start = rest.length - rest.trimStart().length;
  if (rest[start] !== "{") return undefined;
  let depth = 0;
  for (let i = start; i < rest.length; i++) {
    if (rest[i] === "{") depth++;
    else if (rest[i] === "}" && --depth === 0) return rest.slice(i + 1);
  }
  return undefined;
}

function afterPattern(rest, pattern) {
  const match = rest === undefined ? null : pattern.exec(rest);
  return match ? rest.slice(match[0].length) : undefined;
}

const PARAM_NAME = /^\s+(?:\[[\w$.]+(?:=[^\]]*)?\]|[\w$.]+)/;
const TYPE_NAMES = /^\s+[\w$]+(?:\s*,\s*[\w$]+)*/;
const IMPORT_CLAUSE =
  /^\s+(?:\{[^}]*\}|\*\s+as\s+[\w$]+|[\w$]+)\s+from\s+(["'])[^"']+\1/;

const TYPE_TAGS = {
  type: afterType,
  returns: afterType,
  return: afterType,
  param: (rest) => afterPattern(afterType(rest), PARAM_NAME),
  typedef: (rest) => afterPattern(afterType(rest), TYPE_NAMES),
  template: (rest) => afterPattern(afterType(rest) ?? rest, TYPE_NAMES),
  import: (rest) => afterPattern(rest, IMPORT_CLAUSE),
};

function isTypeOnlyJsDoc(text) {
  let rest = text;
  if (!rest) return false;
  while (rest) {
    const tag = /^@(\w+)/.exec(rest);
    const parse = tag && Object.hasOwn(TYPE_TAGS, tag[1]) && TYPE_TAGS[tag[1]];
    if (!parse) return false;
    const after = parse(rest.slice(tag[0].length));
    if (after === undefined || (after && !/^\s/.test(after))) return false;
    rest = after.trimStart();
  }
  return true;
}

function isAllowed(comment) {
  if (comment.type === "Shebang" || DIRECTIVE.test(comment.value)) return true;
  if (comment.type === "Line") return TS_CHECK.test(comment.value);
  const text = jsDocText(comment);
  return text !== null && (INTERNAL.test(text) || isTypeOnlyJsDoc(text));
}

const rule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Ban comments in every JS/TS file except vendored code: src/components/ui, .agents/skills/impeccable and .agents/skills/setup-ts-deep-modules (#435).",
    },
    messages: {
      comment:
        "Comments are banned outside vendored code (#435): only src/components/ui, .agents/skills/impeccable and .agents/skills/setup-ts-deep-modules are exempt. Name or extract so the code explains itself; put a decision's why in the commit message, or an ADR if it clears the bar. Tool directives, `// @ts-check`, JSDoc type tags with no prose (`/** @param {string} id */`) and `/** @internal <who uses it> */` are allowed.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (isAllowed(comment)) continue;
          context.report({ loc: comment.loc, messageId: "comment" });
        }
      },
    };
  },
};

export default rule;
