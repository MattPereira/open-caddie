const CONNECTIONS = new Set(["Client", "Pool"]);

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid opening a raw pg Client or Pool in the test setup outside src/test/db/databases.ts.",
    },
    messages: {
      raw: "A raw `new {{name}}(...)` skips the local-only guard. Open it with `connectTestClient(env, database)` from src/test/db/databases.ts.",
    },
    schema: [],
  },
  create(context) {
    const aliases = new Map();

    function connectionName(callee) {
      if (callee.type === "Identifier") {
        if (aliases.has(callee.name)) return aliases.get(callee.name);
        return CONNECTIONS.has(callee.name) ? callee.name : null;
      }
      if (
        callee.type === "MemberExpression" &&
        !callee.computed &&
        callee.property.type === "Identifier" &&
        CONNECTIONS.has(callee.property.name)
      ) {
        return callee.property.name;
      }
      return null;
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== "pg") return;
        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            CONNECTIONS.has(specifier.imported.name)
          ) {
            aliases.set(specifier.local.name, specifier.imported.name);
          }
        }
      },
      NewExpression(node) {
        const name = connectionName(node.callee);
        if (name) context.report({ node, messageId: "raw", data: { name } });
      },
    };
  },
};

export default rule;
