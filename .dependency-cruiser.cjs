// @ts-check
// Deep-module enforcement for dependency-cruiser.
//
// Each folder under the modules root is a DEEP MODULE: a lot of behaviour
// behind a small interface. A module's PUBLIC SURFACE is its ENTRY POINTS:
// the files at the module root. Implementation lives in SUBFOLDERS and is
// private (by convention `lib/` for implementation and `tests/` for tests,
// though any subfolder is private). Entry points are named by where they may
// run: index.ts (anywhere), server.ts (server only), client.ts (browser only).
// .dependency-cruiser.runtime.cjs checks that index.ts stays runtime-safe.
//
// The only thing you should ever need to edit here is MODULES_ROOT.

/** Where modules live. One immediate child dir per module (flat, no nesting). */
const MODULES_ROOT = "src/modules";

// --- derived patterns (no need to edit) -------------------------------------
const R = MODULES_ROOT;
/**
 * A module's private internals: anything nested inside a module subfolder.
 * The module's root files are its entry points and are NOT matched here:
 * they stay importable from outside.
 */
const MODULE_INTERNALS = `^${R}/[^/]+/[^/]+/`;

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "entrypoint-boundary-from-app",
      comment:
        "App/root code may import a module's entry points (its root files), but nothing inside its subfolders. Import from the module's server.ts if the code needs the server, otherwise its index.ts; if what you need isn't exported there, export just that from the entry point.",
      severity: "error",
      from: { pathNot: `^${R}/` }, // importer is NOT inside any module
      to: { path: MODULE_INTERNALS },
    },
    {
      name: "entrypoint-boundary-across-modules",
      comment:
        "A module's own files import each other freely, but may reach OTHER modules only through their entry points, never their internals. Import from the other module's server.ts if the code needs the server, otherwise its index.ts; if what you need isn't exported there, export just that from the entry point.",
      severity: "error",
      // importer is inside a module ($1), but is not a test file
      from: { path: `^${R}/([^/]+)/`, pathNot: `^${R}/[^/]+/tests/` },
      to: {
        path: MODULE_INTERNALS,
        pathNot: `^${R}/$1/`, // same module → intra-module freedom
      },
    },
    {
      name: "tests-through-entrypoints",
      comment:
        "A module's tests exercise it through its entry points like everyone else: they may import any module's entry points and their own tests/ fixtures, but never any module's internals, not even their own. Test the behaviour through the entry point function that uses it.",
      severity: "error",
      from: { path: `^${R}/([^/]+)/tests/` }, // a test file, in module $1
      to: {
        path: MODULE_INTERNALS,
        pathNot: `^${R}/$1/tests/`, // own tests/ fixtures → allowed
      },
    },
    {
      name: "tests-folder-is-private",
      comment:
        "A module's tests/ folder is reachable only from tests: nothing else may import fixtures. If app code needs it, it isn't a fixture: move it into the module's lib/ and export it from an entry point.",
      severity: "error",
      from: { pathNot: `^${R}/[^/]+/tests/` }, // importer is not itself a test
      to: { path: `^${R}/[^/]+/tests/` },
    },
    {
      name: "tests-arrange-through-entrypoints",
      comment:
        "Module tests and shared fixtures arrange and assert through entry points, never the db or schema, so a storage change breaks only the module that owns it. If this blocks a test, the state it needs probably belongs to another module: arrange it through that module's entry point. The db test harness (src/test/db/) is the one exception.",
      severity: "error",
      from: { path: [`^${R}/[^/]+/tests/`, "^src/test/fixtures/"] },
      to: { path: "^src/db/" },
    },
    {
      name: "seed-through-entrypoints",
      comment:
        "The seed (scripts/seed/) builds its data through module entry points, like tests, so a storage change breaks only the module that owns it. It may read src/db/connection.ts, which holds the local-only database guard, src/db/env.ts, which loads the CLI env files, and src/db/local-databases.ts, which creates and drops whole local databases; none is storage.",
      severity: "error",
      from: { path: "^scripts/seed/" },
      to: {
        path: "^src/db/",
        pathNot: "^src/db/(connection|env|local-databases)\\.ts$",
      },
    },
    {
      name: "e2e-is-a-black-box",
      comment:
        "E2e tests drive the app through URLs and the DOM only, so they survive refactors. Setup that needs app code shells out to a pnpm script.",
      severity: "error",
      from: { path: "^e2e/" },
      to: { path: "^src/" },
    },
    {
      name: "test-support-only-from-tests",
      comment:
        "Shared test support (src/test/, e.g. fixtures every module's tests use) is reachable only from test files, modules' tests/ folders and src/test/ itself, so it never ships in app code. If app code needs it, move it out of src/test/ into the module that owns it, or src/lib/ if no module does.",
      severity: "error",
      from: {
        pathNot: ["\\.test\\.tsx?$", `^${R}/[^/]+/tests/`, "^src/test/"],
      },
      to: { path: "^src/test/" },
    },
    {
      name: "routes-ask-modules-for-data",
      comment:
        "Routes get data from module entry points, never the db or drizzle directly. Type imports count too: the module re-exports any type its callers need.",
      severity: "error",
      from: { path: "^src/app/" },
      to: { path: ["^src/db/", "(^|/)node_modules/drizzle-orm/"] },
    },
    {
      name: "modules-do-not-refresh",
      comment:
        "Modules (and the src/lib/ code they share) never import next/cache. The server action that called the write refreshes the page with refreshIfOk (ADR 0009). refresh() only works inside a server action, and module writes also run from route handlers and crons.",
      severity: "error",
      from: { path: [`^${R}/`, "^src/lib/"] },
      to: { path: "(^|/)node_modules/next/cache(\\.js)?$" },
    },
    {
      name: "no-circular",
      comment:
        "No runtime dependency cycles (type-only edges are ignored). Break the cycle: move the piece both files need into a third file they both import, or make the edge type-only if it only carries types.",
      severity: "error",
      from: {},
      // Type-only edges are erased at runtime, so cycles through them are harmless.
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },

    // --- Layering (optional, off by default) ----------------------------------
    // Interface-hiding controls HOW you import (through the entry points).
    // Layering controls WHICH modules may depend on which. Add your own rules
    // here, e.g.:
    //
    // {
    //   name: "ui-may-not-depend-on-billing",
    //   severity: "error",
    //   from: { path: `^${R}/ui/` },
    //   to:   { path: `^${R}/billing/` },
    // },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    // Without this, TypeScript elides type-only and unused imports before
    // dependency-cruiser sees them, so boundary violations can pass silently.
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
    },
  },
};
