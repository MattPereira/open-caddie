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
    return {
      ImportDeclaration(node) {
        if (node.source.value === "node:child_process") {
          context.report({ node, messageId: "childProcess" });
        }
      },
    };
  },
};

export default rule;
