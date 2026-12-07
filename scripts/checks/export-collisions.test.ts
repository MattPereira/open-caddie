import { describe, expect, it } from "vitest";

import { exportCollisions } from "./export-collisions.mjs";

const schema = `
export const roundScorecardImports = pgTable("round_scorecard_imports", {});
export const rounds = pgTable("rounds", {});
export type RoundScorecardImportStatus = "parsed" | "failed";
`;

const entry = (source: string) => [
  { path: "src/modules/rounds/server.ts", source },
];

describe("exportCollisions", () => {
  it("names an entry point's export that shares a schema export's name", () => {
    expect(
      exportCollisions(
        schema,
        entry(`export const roundScorecardImports = createImporter({});`),
      ),
    ).toEqual([
      { name: "roundScorecardImports", path: "src/modules/rounds/server.ts" },
    ]);
  });

  it.each([
    [`export { roundScorecardImports } from "./lib/production";`, "re-export"],
    [
      `export { importer as roundScorecardImports } from "./lib/production";`,
      "renamed re-export",
    ],
    [`export function rounds() {}`, "function"],
  ])("finds a colliding %#: %s", (source) => {
    expect(exportCollisions(schema, entry(source))).toHaveLength(1);
  });

  it.each([
    [`export const roundScorecardImporter = createImporter({});`, "other name"],
    [
      `export { roundScorecardImports as roundScorecardImporter } from "./lib/production";`,
      "renamed away",
    ],
    [
      `export type { RoundScorecardImportStatus } from "@/db/schema";`,
      "type-only export",
    ],
    [
      `export { type RoundScorecardImportStatus } from "@/db/schema";`,
      "inline type export",
    ],
  ])("ignores %#: %s", (source) => {
    expect(exportCollisions(schema, entry(source))).toEqual([]);
  });
});
