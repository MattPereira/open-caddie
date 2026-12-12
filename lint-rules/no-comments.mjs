// #435: code in src/ explains itself; a decision's why lives in the commit
// message or an ADR. Scoped to src/ in .oxlintrc.json, which also lists the
// files still waiting for a /comment-audit sweep (the ratchet).
//
// Kept: comments a tool reads. Directives may carry a `-- reason` tail, and
// `@internal` keeps its reason because test-audit finds Seams by it.

const DIRECTIVE =
  /^\s*(?:oxlint-(?:disable|enable)(?:-next-line|-line)?|@vitest-environment|@ts-expect-error)(?:\s|:|$)/;

const INTERNAL = /^@internal(?:\s(?!.*\s@\w).*)?$/;

function isInternal(comment) {
  if (comment.type !== "Block" || !comment.value.startsWith("*")) return false;
  const text = comment.value
    .slice(1)
    .split("\n")
    .map((line) => line.replace(/^\s*\*?/, "").trim())
    .join(" ")
    .trim();
  return INTERNAL.test(text);
}

function isAllowed(comment) {
  return (
    comment.type === "Shebang" ||
    DIRECTIVE.test(comment.value) ||
    isInternal(comment)
  );
}

const rule = {
  meta: {
    type: "suggestion",
    docs: { description: "Ban comments in src/ (#435)." },
    messages: {
      comment:
        "Comments are banned in src/ (#435). Name or extract so the code explains itself; put a decision's why in the commit message, or an ADR if it clears the bar. Tool directives and `/** @internal <who uses it> */` are allowed.",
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
