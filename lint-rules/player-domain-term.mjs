const BANNED_WORDS = new Set(["user", "users"]);

const NON_DOMAIN_NAMES = [
  /^(?:\w*User|user)Prompt$|^(?:\w+_)?USER_PROMPT$/,
  /^userAgent$/,
];

const SCHEMA_MODULE = "@/db/schema";
const SCHEMA_FILE = /(?:^|[\\/])db[\\/]schema\.ts$/;

function words(name) {
  return name.split(/_|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
}

function isBanned(name) {
  return (
    words(name).some((word) => BANNED_WORDS.has(word.toLowerCase())) &&
    !NON_DOMAIN_NAMES.some((pattern) => pattern.test(name))
  );
}

function importOf(node, sourceCode) {
  if (node.parent.type.startsWith("Import") && node.parent.local === node) {
    return node.parent.parent;
  }
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const reference = scope.references.find((r) => r.identifier === node);
    if (!reference) continue;
    const def = reference.resolved?.defs[0];
    return def?.type === "ImportBinding" ? def.parent : null;
  }
  return null;
}

function isAllowedBinding(node, context) {
  const { name } = node;
  if (name === "users") {
    if (SCHEMA_FILE.test(context.filename)) return true;
    return importOf(node, context.sourceCode)?.source.value === SCHEMA_MODULE;
  }
  if (/^User\w*Icon$/.test(name)) {
    return importOf(node, context.sourceCode) != null;
  }
  return false;
}

function isPropertyAccess(node) {
  const parent = node.parent;
  return (
    (parent.type === "MemberExpression" &&
      parent.property === node &&
      !parent.computed) ||
    (parent.type === "TSQualifiedName" && parent.right === node) ||
    (parent.type === "ImportSpecifier" &&
      parent.imported === node &&
      parent.local !== node)
  );
}

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Ban User-named identifiers in domain code; say Player (ADR 0007).",
    },
    messages: {
      domainTerm:
        "'{{name}}' says User; domain code says Player (ADR 0007). Rename User to Player (userId -> playerId, users -> players). If it's a name you don't own, such as the Better Auth session or a Postgres role, add `// oxlint-disable-next-line local/player-domain-term -- <reason>`.",
    },
    schema: [],
  },
  create(context) {
    function check(node) {
      if (!isBanned(node.name)) return;
      if (isPropertyAccess(node)) return;
      if (isAllowedBinding(node, context)) return;
      context.report({
        node,
        messageId: "domainTerm",
        data: { name: node.name },
      });
    }
    return {
      Identifier: check,
      JSXIdentifier(node) {
        if (node.parent.type === "JSXAttribute") check(node);
      },
    };
  },
};

export default rule;
