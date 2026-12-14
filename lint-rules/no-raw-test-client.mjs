// Enforces that every pg Client the test setup opens takes its config from
// connectionConfig in src/test/db/databases.ts, so the local-only guard runs
// before CREATE/DROP DATABASE. Scoped to src/test/** in .oxlintrc.json, with
// databases.ts itself exempt.

function isClientCallee(callee) {
  if (callee.type === "Identifier") return callee.name === "Client";
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    callee.property.name === "Client"
  );
}

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid opening a raw pg Client in the test setup outside src/test/db/databases.ts.",
    },
    messages: {
      raw: "A raw `new Client(...)` skips the local-only guard. Open it with `connectTestClient(env, database)` from src/test/db/databases.ts.",
    },
    schema: [],
  },
  create(context) {
    return {
      NewExpression(node) {
        if (isClientCallee(node.callee)) {
          context.report({ node, messageId: "raw" });
        }
      },
    };
  },
};

export default rule;
