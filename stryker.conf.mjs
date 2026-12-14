// @ts-check
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  packageManager: "pnpm",
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: {
    configFile: "vitest.mutation.config.ts",
    related: true,
  },
  reporters: ["clear-text", "progress", "html", "json"],
  coverageAnalysis: "perTest",
  disableBail: true,
  concurrency: 4,
  incremental: true,
  incrementalFile: "reports/stryker-incremental.json",
  mutate: [],
  ignorePatterns: [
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
