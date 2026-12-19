const CHILD_PROCESS = new Set(["child_process", "node:child_process"]);

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep child processes out of src/modules: module code runs in serverless functions, where a spawned command is missing or outlives the request.",
    },
    messages: {
      childProcess:
        "Module code can't start a child process. Move the command to a script under scripts/.",
    },
    schema: [],
  },
  create(context) {
    function check(node, source) {
      if (source?.type === "Literal" && CHILD_PROCESS.has(source.value)) {
        context.report({ node, messageId: "childProcess" });
      }
    }

    return {
      ImportDeclaration: (node) => check(node, node.source),
      ImportExpression: (node) => check(node, node.source),
      CallExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "require")
          check(node, node.arguments[0]);
      },
    };
  },
};

export default rule;
