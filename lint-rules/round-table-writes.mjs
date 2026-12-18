const ROUND_WRITES = "src/modules/rounds/lib/writes.ts";
const SCORECARD_WRITES = "src/modules/rounds/lib/scorecard-writes.ts";

const OWNERS = {
  rounds: {
    insert: [ROUND_WRITES],
    delete: [ROUND_WRITES],
    update: [ROUND_WRITES, SCORECARD_WRITES],
  },
  roundScores: {
    insert: [SCORECARD_WRITES],
    delete: [SCORECARD_WRITES],
    update: [SCORECARD_WRITES],
  },
  greenies: {
    insert: [SCORECARD_WRITES],
    delete: [SCORECARD_WRITES],
    update: [SCORECARD_WRITES],
  },
};

const isSchemaSource = (source) =>
  source === "@/db/schema" || /^\.{1,2}\/(?:.*\/)?schema$/.test(source);

const normalize = (filename) => filename.replaceAll("\\", "/");

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep Round writes in their owning files: inserts and deletes of rounds in rounds/lib/writes.ts, writes to roundScores and greenies in rounds/lib/scorecard-writes.ts.",
    },
    messages: {
      foreign:
        "`{{method}}({{table}})` belongs in {{owners}}. Call the rounds module's write there instead of writing the table here.",
    },
    schema: [],
  },
  create(context) {
    const filename = normalize(context.filename);
    const tables = new Map();
    const namespaces = new Set();

    function tableOf(node) {
      if (!node) return null;
      if (node.type === "Identifier") return tables.get(node.name) ?? null;
      if (
        node.type === "MemberExpression" &&
        !node.computed &&
        node.object.type === "Identifier" &&
        namespaces.has(node.object.name) &&
        node.property.type === "Identifier" &&
        Object.hasOwn(OWNERS, node.property.name)
      ) {
        return node.property.name;
      }
      return null;
    }

    return {
      ImportDeclaration(node) {
        if (!isSchemaSource(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") {
            namespaces.add(specifier.local.name);
          } else if (
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            Object.hasOwn(OWNERS, specifier.imported.name)
          ) {
            tables.set(specifier.local.name, specifier.imported.name);
          }
        }
      },
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type !== "MemberExpression" ||
          callee.computed ||
          callee.property.type !== "Identifier"
        ) {
          return;
        }
        const method = callee.property.name;
        const table = tableOf(node.arguments[0]);
        if (!table) return;
        const owners = OWNERS[table][method];
        if (!owners) return;
        if (owners.some((owner) => `/${filename}`.endsWith(`/${owner}`)))
          return;
        context.report({
          node,
          messageId: "foreign",
          data: { method, table, owners: owners.join(" or ") },
        });
      },
    };
  },
};

export default rule;
