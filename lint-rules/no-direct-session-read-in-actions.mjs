// A route action that reads the session by hand keeps its guarantee only while
// whoever edits it remembers to. authedAction() and authedFormAction() take
// the acting Player from the session for every action built with them.
// Scoped to src/app/**/actions.ts in .oxlintrc.json.

const SESSION_READS = new Set(["getSignedInPlayer", "getCurrentPlayer"]);

function calledName(callee) {
  if (callee.type === "Identifier") return callee.name;
  if (callee.type === "MemberExpression" && !callee.computed) {
    return callee.property.name;
  }
  return null;
}

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Route actions get the acting Player through authedAction, not a direct session read.",
    },
    messages: {
      directRead:
        "{{name}}() reads the session by hand in a route action. Build the action with authedAction() (or authedFormAction() for a useActionState form) from @/modules/players/server: it reads the session, parses the input and hands the handler the acting Player. Its `refuse` option shapes the refusal; `requireStoredPlayer` refuses a deleted Player.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const name = calledName(node.callee);
        if (name && SESSION_READS.has(name)) {
          context.report({ node, messageId: "directRead", data: { name } });
        }
      },
    };
  },
};

export default rule;
