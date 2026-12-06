// Integration test files share a worker's module cache (isolate: false in
// vitest.config.ts), so a module mock declared in one file doesn't apply once an
// earlier file on the worker has loaded the real module: the test passes or
// fails depending on which files ran before it. Module mocks belong in
// src/test/mocks/setup.ts. Scoped to *.integration.test.ts in .oxlintrc.json.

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
    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.object.type === "Identifier" &&
          callee.object.name === "vi" &&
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
