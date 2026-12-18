const MOCKS = new Set(["mock", "doMock", "unmock", "doUnmock"]);

const rule = {
  meta: {
    type: "problem",
    docs: { description: "Forbid per-file module mocks in integration tests." },
    messages: {
      perFile:
        "Integration tests share modules, so `vi.{{name}}` here is order-dependent. Mock the module in src/test/mocks/setup.ts and import its handle from src/test/mocks/.",
    },
    schema: [],
  },
  create(context) {
    const viNames = new Set(["vi"]);
    const namespaces = new Set();

    function isVi(node) {
      if (node.type === "Identifier") return viNames.has(node.name);
      return (
        node.type === "MemberExpression" &&
        !node.computed &&
        node.object.type === "Identifier" &&
        namespaces.has(node.object.name) &&
        node.property.name === "vi"
      );
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== "vitest") return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") {
            namespaces.add(specifier.local.name);
          } else if (
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            specifier.imported.name === "vi"
          ) {
            viNames.add(specifier.local.name);
          }
        }
      },
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          isVi(callee.object) &&
          MOCKS.has(callee.property.name)
        ) {
          context.report({
            node,
            messageId: "perFile",
            data: { name: callee.property.name },
          });
        }
      },
    };
  },
};

export default rule;
