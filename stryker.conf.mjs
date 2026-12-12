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
    // Cohort-005 had to turn this off because its path aliases hid tests from
    // Vite's import graph. Here the `@` alias lives in vitest.config.ts, which
    // Vite resolves, so the search works: on scoring.ts it ran 31 of 359 unit
    // tests and gave every mutant the same status as a full run.
    related: true,
  },
  reporters: ["clear-text", "progress", "html", "json"],
  // Each mutant runs only the tests that reached its line in the initial run
  // (about 2 per mutant), so a survivor no longer costs a whole suite rerun.
  coverageAnalysis: "perTest",
  // With bail on, Vitest 4.1 can tear a worker down before it reports the
  // failing test, so a killed mutant reads as 0 tests run and counts as
  // Survived, a different set every run (#479). Each mutant runs ~2 tests, so
  // bail saved nothing.
  disableBail: true,
  // Each integration test runner builds its own template database. Four runners
  // kept Postgres connections and migrations manageable.
  concurrency: 4,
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
