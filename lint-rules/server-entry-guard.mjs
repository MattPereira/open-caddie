const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        'Require server.ts to import "server-only" first, so a client import of its db, session and secret-touching code fails the build instead of bundling it.',
    },
    messages: {
      missing: 'A module server.ts must start with `import "server-only";`.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program(node) {
        const first = node.body[0];
        const guarded =
          first?.type === "ImportDeclaration" &&
          first.source.value === "server-only" &&
          first.specifiers.length === 0;
        if (!guarded)
          context.report({ node: first ?? node, messageId: "missing" });
      },
    };
  },
};

export default rule;
