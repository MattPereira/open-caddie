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

const SQL_NAMES = {
  rounds: "rounds",
  round_scores: "roundScores",
  roundscores: "roundScores",
  greenies: "greenies",
};

const SQL_WRITE =
  /\b(insert\s+into|update|delete\s+from)\s+(?:"?public"?\.)?"?(rounds|round_scores|roundScores|greenies)\b/gi;

const sqlWrites = (text) =>
  [...text.matchAll(SQL_WRITE)].map(([, verb, name]) => ({
    method: verb.split(/\s/)[0].toLowerCase(),
    table: SQL_NAMES[name.toLowerCase()],
  }));

const isSqlTag = (tag) => tag.type === "Identifier" && tag.name === "sql";

const isSqlRaw = (callee) =>
  callee.type === "MemberExpression" &&
  !callee.computed &&
  callee.object.type === "Identifier" &&
  callee.object.name === "sql" &&
  callee.property.type === "Identifier" &&
  callee.property.name === "raw";

const staticText = (node) => {
  if (node?.type === "Literal" && typeof node.value === "string")
    return node.value;
  if (node?.type === "TemplateLiteral")
    return node.quasis.map((quasi) => quasi.value.cooked ?? "").join(" ");
  return null;
};

const isSchemaSource = (source) =>
  source === "@/db/schema" || /^\.{1,2}\/(?:.*\/)?schema$/.test(source);

const normalize = (filename) => filename.replaceAll("\\", "/");

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep Round writes in their owning files, through Drizzle or raw SQL: inserts and deletes of rounds in rounds/lib/writes.ts, writes to roundScores and greenies in rounds/lib/scorecard-writes.ts, so the rounds module stays the one place that decides whether a Round exists and what its scorecard holds (#521).",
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

    function check(node, method, table) {
      const owners = OWNERS[table][method];
      if (!owners) return;
      if (owners.some((owner) => `/${filename}`.endsWith(`/${owner}`))) return;
      context.report({
        node,
        messageId: "foreign",
        data: { method, table, owners: owners.join(" or ") },
      });
    }

    function checkSql(node, text) {
      for (const { method, table } of sqlWrites(text))
        check(node, method, table);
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
      TaggedTemplateExpression(node) {
        if (!isSqlTag(node.tag)) return;
        const { quasis, expressions } = node.quasi;
        const text = quasis
          .map((quasi, i) => {
            const table = i < expressions.length ? tableOf(expressions[i]) : "";
            return `${quasi.value.cooked ?? ""}${table ?? "?"}`;
          })
          .join("");
        checkSql(node, text);
      },
      CallExpression(node) {
        const { callee } = node;
        if (isSqlRaw(callee)) {
          const text = staticText(node.arguments[0]);
          if (text !== null) checkSql(node, text);
          return;
        }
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
        check(node, method, table);
      },
    };
  },
};

export default rule;
