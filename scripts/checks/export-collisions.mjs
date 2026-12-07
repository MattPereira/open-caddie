// @ts-check
// Finds module entry-point exports named like a src/db/schema.ts export. A
// table and a service sharing a name (#405's `roundScorecardImports`) leave a
// caller one import path away from the wrong thing.
import ts from "typescript";

/**
 * Value exports only: a type re-exported from the schema is the same thing.
 * @param {string} source
 * @returns {string[]}
 */
function exportedValueNames(source) {
  const file = ts.createSourceFile("x.ts", source, ts.ScriptTarget.Latest);
  /** @type {string[]} */
  const names = [];
  const isExported = (/** @type {ts.Node} */ node) =>
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some(
      (m) => m.kind === ts.SyntaxKind.ExportKeyword,
    );
  for (const statement of file.statements) {
    if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name))
          names.push(declaration.name.text);
      }
    } else if (
      (ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement)) &&
      isExported(statement) &&
      statement.name
    ) {
      names.push(statement.name.text);
    } else if (
      ts.isExportDeclaration(statement) &&
      !statement.isTypeOnly &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause)
    ) {
      for (const element of statement.exportClause.elements) {
        if (!element.isTypeOnly) names.push(element.name.text);
      }
    }
  }
  return names;
}

/**
 * @param {string} schemaSource
 * @param {{ path: string; source: string }[]} entries
 * @returns {{ name: string; path: string }[]}
 */
export function exportCollisions(schemaSource, entries) {
  const schemaNames = new Set(exportedValueNames(schemaSource));
  return entries.flatMap(({ path, source }) =>
    exportedValueNames(source)
      .filter((name) => schemaNames.has(name))
      .map((name) => ({ name, path })),
  );
}
