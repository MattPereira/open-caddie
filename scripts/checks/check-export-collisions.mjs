#!/usr/bin/env node
// Runs exportCollisions over every module entry point, in lint:boundaries.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { exportCollisions } from "./export-collisions.mjs";

const MODULES = "src/modules";
const ENTRY_POINTS = ["index.ts", "server.ts", "client.ts"];

const entries = readdirSync(MODULES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((module) =>
    ENTRY_POINTS.map((file) => join(MODULES, module.name, file)),
  )
  .filter((path) => existsSync(path))
  .map((path) => ({ path, source: readFileSync(path, "utf8") }));

const collisions = exportCollisions(
  readFileSync("src/db/schema.ts", "utf8"),
  entries,
);

if (collisions.length === 0) process.exit(0);

console.error("\nModule exports named like a src/db/schema.ts export:\n");
for (const { name, path } of collisions) console.error(`  ${name}  ${path}`);
console.error(`
A caller could import the table where it meant the module's export, or the
reverse. Rename the module's export: the schema's names follow its tables.
`);
process.exit(1);
