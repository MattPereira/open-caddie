// @ts-check
/* oxlint-disable typescript/no-require-imports -- CJS config file */
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const base = require("./.dependency-cruiser.cjs");

/** @type {{ scripts: Record<string, string> }} */
const { scripts } = JSON.parse(
  readFileSync(join(__dirname, "package.json"), "utf8"),
);

const SEED_ENTRY_SCRIPTS = [
  ...new Set(
    Object.values(scripts).flatMap((command) =>
      [
        ...command.matchAll(/(?:^|\s)(?:\.\/)?(scripts\/seed\/[\w./-]+\.ts)/g),
      ].map((match) => match[1]),
    ),
  ),
];

/** @param {string} path */
const exactPath = (path) => `^${path.replaceAll(".", "\\.")}$`;

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "seed-guards-before-db",
      comment:
        "src/db/index.ts picks its driver from DATABASE_DRIVER and connects as it loads, so a seed command (a scripts/seed/ file a package.json script runs) must call requireLocalDatabase() before anything loads it. No static import path from the command may reach it: import the code that needs the db with `await import(...)` after the guard, as index.ts does with ./world.",
      severity: "error",
      from: { path: SEED_ENTRY_SCRIPTS.map(exactPath) },
      to: { path: "^src/db/index\\.ts$", reachable: true },
    },
  ],
  options: {
    ...base.options,
    tsPreCompilationDeps: false,
    exclude: { dynamic: true },
  },
};
