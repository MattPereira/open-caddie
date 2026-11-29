// @ts-check
// `scripts/test/mutate-diff.ts` starts every run and supplies the file list.
// Run: pnpm test:mutation
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  packageManager: "pnpm",
  testRunner: "vitest",
  // pnpm's isolated node_modules hides the runner from auto-discovery.
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: {
    configFile: "vitest.mutation.config.ts",
    // The runner's "related" search goes through Vite's import graph, which
    // can miss tests behind the `@` alias and conclude there are none.
    related: false,
  },
  reporters: ["clear-text", "progress", "html", "json"],
  // "perTest"/"all" rely on the same related search. "off" runs the unit
  // suite for every mutant: slower per mutant, but reliable.
  coverageAnalysis: "off",
  // Incremental mode narrows the `--mutate` list further; it does not replace
  // it. After you fix one survivor, Stryker re-examines only the mutants that
  // fix can affect. The cache is local and gitignored.
  incremental: true,
  incrementalFile: "reports/stryker-incremental.json",
  // Keep empty: `scripts/test/mutate-diff.ts` passes `--mutate` every run.
  mutate: [],
  ignorePatterns: [
    // Never needed by the sandbox. .vercel holds symlinked dirs, which the
    // sandbox copy fails on with EISDIR.
    ".claude/**",
    ".agents/**",
    "coverage/**",
    ".vercel/**",
    ".next/**",
    "evals/**/runs/**",
  ],
  tempDirName: ".stryker-tmp",
};

export default config;
