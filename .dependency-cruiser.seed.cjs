// @ts-check
/* oxlint-disable typescript/no-require-imports -- CJS config file */
const base = require("./.dependency-cruiser.cjs");
const { exactPaths } = require("./scripts/checks/directive-files.cjs");
const { packageScriptFiles } = require("./scripts/checks/package-scripts.cjs");

const SEED_ENTRY_SCRIPTS = [
  ...new Set(
    packageScriptFiles()
      .map(({ file }) => file)
      .filter((file) => /^scripts\/seed\/.+\.ts$/.test(file)),
  ),
];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "seed-guards-before-db",
      comment:
        "src/db/index.ts picks its driver from DATABASE_DRIVER and connects as it loads, so a seed command (a scripts/seed/ file a package.json script runs) must call requireLocalDatabase() before anything loads it. No static import path from the command may reach it: import the code that needs the db with `await import(...)` after the guard, as index.ts does with ./world.",
      severity: "error",
      from: { path: exactPaths(SEED_ENTRY_SCRIPTS) },
      to: { path: "^src/db/index\\.ts$", reachable: true },
    },
  ],
  options: {
    ...base.options,
    tsPreCompilationDeps: false,
    exclude: { dynamic: true },
  },
};
