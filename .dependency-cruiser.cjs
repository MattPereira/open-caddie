// @ts-check
const MODULES_ROOT = "src/modules";

const R = MODULES_ROOT;
const MODULE_INTERNALS = `^${R}/[^/]+/[^/]+/`;

const COMPONENT_LAYERS = ["ui|icons", "generic", "features", "layout"];

const componentLayerRules = COMPONENT_LAYERS.slice(0, -1).map((layer, i) => ({
  name: `components-import-downward-${layer.replace("|", "-")}`,
  comment:
    "Component folders import one way: ui and icons <- generic <- features <- layout <- src/app (src/components/README.md). Move the importing file up to the folder that matches what it now needs, or move the piece it needs down.",
  severity: /** @type {const} */ ("error"),
  from: { path: `^src/components/(${layer})/` },
  to: {
    path: `^src/components/(${COMPONENT_LAYERS.slice(i + 1).join("|")})/`,
  },
}));

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "entrypoint-boundary-from-app",
      comment:
        "App/root code may import a module's entry points (its root files), but nothing inside its subfolders. Import from the module's server.ts if the code needs the server, otherwise its index.ts; if what you need isn't exported there, export just that from the entry point.",
      severity: "error",
      from: { pathNot: `^${R}/` },
      to: { path: MODULE_INTERNALS },
    },
    {
      name: "entrypoint-boundary-across-modules",
      comment:
        "A module's own files import each other freely, but may reach OTHER modules only through their entry points, never their internals. Import from the other module's server.ts if the code needs the server, otherwise its index.ts; if what you need isn't exported there, export just that from the entry point.",
      severity: "error",
      from: { path: `^${R}/([^/]+)/`, pathNot: `^${R}/[^/]+/tests/` },
      to: {
        path: MODULE_INTERNALS,
        pathNot: `^${R}/$1/`,
      },
    },
    {
      name: "tests-through-entrypoints",
      comment:
        "A module's tests exercise it through its entry points like everyone else: they may import any module's entry points and their own tests/ fixtures, but never any module's internals, not even their own. Test the behaviour through the entry point function that uses it.",
      severity: "error",
      from: { path: `^${R}/([^/]+)/tests/` },
      to: {
        path: MODULE_INTERNALS,
        pathNot: `^${R}/$1/tests/`,
      },
    },
    {
      name: "tests-folder-is-private",
      comment:
        "A module's tests/ folder is reachable only from tests: nothing else may import fixtures. If app code needs it, it isn't a fixture: move it into the module's lib/ and export it from an entry point.",
      severity: "error",
      from: { pathNot: `^${R}/[^/]+/tests/` },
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
        "The seed (scripts/seed/) builds its data through module entry points, like tests, so a storage change breaks only the module that owns it. It may read src/db/connection.ts, which holds the local-only database guard, src/db/env.ts, which loads the CLI env files, src/db/local-databases.ts, which creates and drops whole local databases, and src/db/prod-copy.ts, which checks the local copy of prod's migrations; none is storage.",
      severity: "error",
      from: { path: "^scripts/seed/" },
      to: {
        path: "^src/db/",
        pathNot: "^src/db/(connection|env|local-databases|prod-copy)\\.ts$",
      },
    },
    {
      name: "e2e-is-a-black-box",
      comment:
        "E2e tests drive the app through URLs and the DOM only, so they survive refactors. Setup that needs app code shells out to a pnpm script. The servers' ports and database name, which aren't app code, come from scripts/dev/e2e-servers.ts.",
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
    ...componentLayerRules,
    {
      name: "components-below-routes",
      comment:
        "src/components sits below src/app, so it never imports from a route. The exception is features and layout, which may import a route's actions.ts and schema.ts to call its Server Actions. Move the piece both need into src/components, src/lib or a module.",
      severity: "error",
      from: { path: "^src/components/" },
      to: { path: "^src/app/", pathNot: "/(actions|schema)\\.ts$" },
    },
    {
      name: "generic-components-call-no-actions",
      comment:
        "ui, icons and generic components would fit any app, so they take data and callbacks as props. One that calls a Server Action or uses a route's schema knows Open Caddie: move it to its subject's folder in src/components/features (src/components/README.md).",
      severity: "error",
      from: { path: "^src/components/(ui|icons|generic)/" },
      to: {
        path: [
          "^src/app/(actions|schema)\\.ts$",
          "^src/app/.+/(actions|schema)\\.ts$",
        ],
      },
    },
    {
      name: "route-components-stay-in-section",
      comment:
        "A _components folder serves only its own section: the first folder under src/app or src/app/(app). A component two sections use moves to src/components (src/components/README.md).",
      severity: "error",
      from: { path: "^src/app/(?:\\(app\\)/)?([^/(_][^/]*)/" },
      to: {
        path: "/_components/",
        pathNot: "^src/app/(\\(app\\)/)?$1/",
      },
    },
    {
      name: "home-components-stay-at-home",
      comment:
        "The home page and the layout beside it are a section of their own: they use only src/app/(app)/_components. A component home shares with another section moves to src/components (src/components/README.md).",
      severity: "error",
      from: { path: "^src/app/\\(app\\)/(_[^/]+/.+|[^/]+)$" },
      to: {
        path: "^src/app/.*_components/",
        pathNot: "^src/app/\\(app\\)/_components/",
      },
    },
    {
      name: "root-components-stay-at-root",
      comment:
        "The root layout and the files beside it are a section of their own: they use only src/app/_components. A component they share with another section moves to src/components (src/components/README.md).",
      severity: "error",
      from: { path: "^src/app/(_[^/]+/.+|[^/]+)$" },
      to: {
        path: "^src/app/.*_components/",
        pathNot: "^src/app/_components/",
      },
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
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
    },
  },
};
