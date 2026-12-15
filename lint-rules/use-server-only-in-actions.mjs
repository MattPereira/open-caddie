const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        'Allow "use server" only in route actions.ts files, which read the session: module writes take the acting Player\'s id, so as public endpoints a client could pass any id and bypass authorization.',
    },
    messages: {
      useServer:
        "\"use server\" belongs only in a route actions.ts that reads the session: every export here would be a public endpoint. Move the action into the route's actions.ts, build it with authedAction() from @/modules/players/server, and pass the actor's id to the module.",
    },
    schema: [],
  },
  create(context) {
    return {
      ExpressionStatement(node) {
        if (node.directive === "use server") {
          context.report({ node, messageId: "useServer" });
        }
      },
    };
  },
};

export default rule;
