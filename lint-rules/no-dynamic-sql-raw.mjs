// sql.raw() sends its argument to Postgres unescaped, so a dynamic value in it
// is an injection hole. Only static strings pass; dynamic values go through the
// sql`` template tag, which parameterizes them.

const isStaticString = (node) =>
  (node.type === "Literal" && typeof node.value === "string") ||
  (node.type === "TemplateLiteral" && node.expressions.length === 0);

const isSqlRaw = (callee) =>
  callee.type === "MemberExpression" &&
  !callee.computed &&
  callee.object.type === "Identifier" &&
  callee.object.name === "sql" &&
  callee.property.name === "raw";

const rule = {
  meta: {
    type: "problem",
    docs: { description: "Allow only static strings in sql.raw()." },
    messages: {
      dynamic:
        "sql.raw() sends its argument unescaped. Pass a static string. Put dynamic values in the sql`` tag (sql`... ${value}`) and dynamic table or column names in sql.identifier(name).",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!isSqlRaw(node.callee)) return;
        const [arg] = node.arguments;
        if (arg && isStaticString(arg)) return;
        context.report({ node: arg ?? node, messageId: "dynamic" });
      },
    };
  },
};

export default rule;
