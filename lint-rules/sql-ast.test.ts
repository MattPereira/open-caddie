import { describe, expect, it } from "vitest";

import { isSqlRaw } from "./sql-ast.mjs";

const member = (
  object: Record<string, unknown>,
  property: Record<string, unknown>,
  computed = false,
) => ({ type: "MemberExpression", object, property, computed });

const sql = { type: "Identifier", name: "sql" };
const raw = { type: "Identifier", name: "raw" };

describe("isSqlRaw", () => {
  it("matches sql.raw", () => {
    expect(isSqlRaw(member(sql, raw))).toBe(true);
  });

  it.each([
    ["a bare call", { type: "Identifier", name: "raw" }],
    ["another object", member({ type: "Identifier", name: "db" }, raw)],
    ["another method", member(sql, { type: "Identifier", name: "identifier" })],
    ["a computed member", member(sql, { type: "Literal", value: "raw" }, true)],
    ["a computed identifier", member(sql, raw, true)],
    ["a private name", member(sql, { type: "PrivateIdentifier", name: "raw" })],
    ["a nested object", member(member(sql, raw), raw)],
  ])("rejects %s", (_, callee) => {
    expect(isSqlRaw(callee)).toBe(false);
  });
});
